// What one viewer should hear about episodes that have just aired.

import { showProgress } from "../../../Frontend/src/lib/watchProgress.js";

// Up to this many unwatched episodes you are still following along; beyond it,
// only a new season is worth a message.
const FOLLOWING_ALONG_MAX = 2;

const isLogged = ({ watches, ratings }, seasonNumber, episodeNumber) =>
  [...watches.filter((row) => row.watched_at || row.is_undated), ...ratings]
    .filter((row) => row.media_type === "episode")
    .some(
      (row) =>
        row.season_number === seasonNumber &&
        row.episode_number === episodeNumber,
    );

// The last episode seen, taking them to be watched in order.
function positionOf(bySeason) {
  let position = null;
  const numbered = [...bySeason].filter(([number]) => number > 0);
  for (const [season, { watched }] of numbered.sort(([a], [b]) => a - b)) {
    if (watched > 0) {
      position = { season, episode: watched };
    }
  }
  return position;
}

function stateOf(watchedCount, waiting) {
  if (watchedCount === 0) {
    return "new";
  }
  if (waiting === 0) {
    return "caught_up";
  }
  return waiting <= FOLLOWING_ALONG_MAX ? "waiting" : "behind";
}

function isWorthTelling(state, isPremiere, viewer) {
  if (state === "behind") {
    return isPremiere;
  }
  if (state === "new") {
    return Boolean(viewer.followedOn) || (Boolean(viewer.list) && isPremiere);
  }
  return true;
}

function reasonOf(state, viewer) {
  if (state !== "new") {
    return "watching";
  }
  return viewer.followedOn ? "following" : "list";
}

// Progress as it stood once these episodes were out.
function progressAfter({ show, season, fresh, viewer }) {
  const newest = fresh.at(-1);
  return showProgress({
    seasons: show.seasons ?? [],
    lastEpisode: {
      season_number: season.season_number,
      episode_number: newest.episode_number,
      air_date: newest.air_date,
    },
    episodeDays: new Map([[season.season_number, season.episodes]]),
    watches: viewer.watches,
    ratings: viewer.ratings,
    today: newest.air_date,
  });
}

const spanOf = (season, fresh) => {
  const first = fresh[0].episode_number;
  const last = fresh.at(-1).episode_number;
  const isPremiere = first === season.episodes[0].episode_number;
  const isLast = last === season.episodes.at(-1).episode_number;
  return {
    season: season.season_number,
    first,
    last,
    isPremiere,
    isFinale: isLast && !isPremiere,
    isWholeSeason: isPremiere && isLast && fresh.length > 1,
  };
};

// How the viewer stands with these episodes, or null if there is nothing left of
// them to see. Specials are extra, as everywhere.
function standing({ show, season, fresh, viewer }) {
  const number = season.season_number;
  const unseen = fresh.filter(
    (episode) => !isLogged(viewer, number, episode.episode_number),
  );
  if (number === 0 || unseen.length === 0) {
    return null;
  }
  const progress = progressAfter({ show, season, fresh, viewer });
  const ofSeason = progress.bySeason.get(number);
  const isSeen = !ofSeason || ofSeason.watched >= ofSeason.total;
  return isSeen ? null : { ...progress, unseen };
}

// `fresh` are the episodes of `season` that aired on one day, in order.
export function episodeNews({ show, season, fresh, viewer }) {
  const found = standing({ show, season, fresh, viewer });
  if (!found) {
    return null;
  }
  const { watched, total, bySeason, unseen } = found;
  const waiting = Math.max(0, total - watched - unseen.length);
  const state = stateOf(watched, waiting);
  const span = spanOf(season, fresh);
  if (!isWorthTelling(state, span.isPremiere, viewer)) {
    return null;
  }
  return {
    ...span,
    state,
    waiting,
    at: state === "behind" ? positionOf(bySeason) : null,
    reason: reasonOf(state, viewer),
  };
}
