// One title, once a day: what is new about it for each person who cares.

import { addDays } from "../time/dates.js";
import { episodeNews } from "./episodes.js";
import { movieReleases } from "./movies.js";
import { morningOf, nextMorning } from "./morning.js";
import { currentOffers, includedOn, offerNews } from "./offers.js";

// A missed day or two is caught up on; older news is stale.
const DAYS_BACK = 3;
// Releases are announced on their day, so tomorrow's are written already.
const MOVIE_DAYS_BACK = 2;
const DATE_LENGTH = "YYYY-MM-DD".length;

const daysFrom = (first, count) =>
  Array.from({ length: count }, (_, offset) => addDays(first, offset));

const isTracking = (viewer) =>
  Boolean(viewer.followedOn) || Boolean(viewer.list);

const trackedSince = (viewer) =>
  [viewer.followedOn, viewer.list?.addedOn].filter(Boolean).sort()[0];

function listReason(viewer) {
  if (!viewer.list) {
    return { reason: "following" };
  }
  return {
    reason: "list",
    listName: viewer.list.name,
    listedOn: viewer.list.addedOn,
  };
}

const hasSeenMovie = ({ watches, ratings }) =>
  ratings.length > 0 || watches.some((row) => row.watched_at || row.is_undated);

function movieNotices(context, viewer) {
  const { movie, today, title } = context;
  if (!movie || !viewer.wants.movies || !isTracking(viewer)) {
    return [];
  }
  // The days back, today and tomorrow.
  const days = daysFrom(addDays(today, -MOVIE_DAYS_BACK), MOVIE_DAYS_BACK + 2);
  return movieReleases(movie, viewer.region, days)
    .filter((release) => release.day >= trackedSince(viewer))
    .map((release) => ({
      key: `movie:${title.tmdbId}:${release.kind}`,
      type: "movie_release",
      deliverAt: morningOf(release.day, viewer.timeZone),
      detail: { ...release, region: viewer.region, ...listReason(viewer) },
    }));
}

// Episodes of the newest season, one notice for each day some aired.
function episodeNotices(context, viewer) {
  const { show, season, today, title } = context;
  if (!season || !viewer.wants.episodes) {
    return [];
  }
  const days = daysFrom(addDays(today, -DAYS_BACK), DAYS_BACK);
  return days.flatMap((day) => {
    const fresh = season.episodes.filter((episode) => episode.air_date === day);
    const news =
      fresh.length > 0 && episodeNews({ show, season, fresh, viewer });
    if (!news || (news.state === "new" && trackedSince(viewer) > day)) {
      return [];
    }
    return [
      {
        key: `episodes:${title.tmdbId}:${day}`,
        type: "episodes",
        deliverAt: morningOf(addDays(day, 1), viewer.timeZone),
        detail: { ...news, listName: viewer.list?.name },
      },
    ];
  });
}

function arrivalFor({ offers, known, checkedRegions }, viewer) {
  if (!viewer.wants.streaming || !isTracking(viewer)) {
    return null;
  }
  return offerNews({
    offers,
    known,
    checkedRegions,
    regions: viewer.watchRegions,
    providerIds: viewer.providerIds,
  });
}

function whereNow({ offers }, viewer) {
  const included = includedOn({
    offers,
    regions: viewer.watchRegions,
    providerIds: viewer.providerIds,
  });
  return included ? { ...included, offer: null } : {};
}

// An arrival joins a release notice. If that one went out before, or there is
// none, the arrival is sent by itself.
async function sendTo(context, viewer) {
  const { repo, title, today, now } = context;
  // Nothing at all about a movie already seen.
  if (title.mediaType === "movie" && hasSeenMovie(viewer)) {
    return;
  }
  const send = (notice) =>
    repo.send({ profileId: viewer.id, ...title, ...notice });
  const releases =
    title.mediaType === "movie"
      ? movieNotices(context, viewer)
      : episodeNotices(context, viewer);

  let arrival = arrivalFor(context, viewer);
  for (const release of releases.reverse()) {
    const services = arrival ?? whereNow(context, viewer);
    const isNew = await send({
      ...release,
      detail: { ...release.detail, ...services },
    });
    arrival = isNew ? null : arrival;
  }
  if (arrival) {
    const { region, offer } = arrival;
    await send({
      key: `streaming:${title.mediaType}:${title.tmdbId}:${region}:${offer}:${today}`,
      type: "streaming",
      deliverAt: nextMorning(now, viewer.timeZone),
      detail: { ...arrival, ...listReason(viewer) },
    });
  }
}

// The season that holds the newest aired episode, if that was lately.
async function recentSeason({ tmdb, title, today }, show) {
  const last = show?.last_episode_to_air;
  if (!last || !(last.air_date >= addDays(today, -DAYS_BACK))) {
    return null;
  }
  return tmdb.season(title.tmdbId, last.season_number);
}

async function readTitle(tmdb, title, today) {
  if (title.mediaType === "movie") {
    const movie = await tmdb.movie(title.tmdbId);
    return { facts: movie, movie };
  }
  const show = await tmdb.show(title.tmdbId);
  const season = await recentSeason({ tmdb, title, today }, show);
  return { facts: show, show, season };
}

export async function checkTitle({ title, repo, tmdb, now }) {
  const today = now.toISOString().slice(0, DATE_LENGTH);
  const viewers = await repo.viewers(title);
  const regions = [
    ...new Set(
      viewers.flatMap((v) => (v.providerIds.length > 0 ? v.watchRegions : [])),
    ),
  ];
  const { facts, ...found } = await readTitle(tmdb, title, today);

  if (facts) {
    const offers = currentOffers(facts["watch/providers"], regions);
    const context = {
      ...found,
      title,
      repo,
      today,
      now,
      offers,
      known: await repo.knownOffers(title),
      checkedRegions: await repo.checkedRegions(title),
    };
    for (const viewer of viewers) {
      await sendTo(context, viewer);
    }
    await repo.saveOffers(title, { offers, today });
  }
  await repo.markChecked(title, { today, regions });
}
