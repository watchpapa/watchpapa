// What "Continue watching" offers: the shows you started, and the next episode of each.
import { localDay } from "./watchActivity.js";
import { highestSeen, showProgress } from "./watchProgress.js";

const NEW_FOR_DAYS = 7;
const DAY_MS = 86_400_000;

const showIdOf = (row) => {
  if (row.media_type === "movie") return null;
  return row.media_type === "show" ? row.tmdb_id : row.tmdb_show_id;
};

// When a row last says something about watching: the day watched, else the day saved.
const touchedAt = (row) => `${row.watched_at ?? (row.created_at ? localDay(row.created_at) : "")} ${row.created_at ?? ""}`;

// The diary grouped by show, the one watched most recently first.
export function startedShows(watches, ratings, stoppedIds) {
  const shows = new Map();
  const add = (kind, row) => {
    const showId = showIdOf(row);
    if (!showId || stoppedIds.has(showId)) return;
    if (!shows.has(showId)) shows.set(showId, { showId, watches: [], ratings: [], latest: "" });
    const show = shows.get(showId);
    show[kind].push(row);
    if (touchedAt(row) > show.latest) show.latest = touchedAt(row);
  };
  watches.forEach((row) => add("watches", row));
  ratings.forEach((row) => add("ratings", row));
  return [...shows.values()].sort((a, b) => b.latest.localeCompare(a.latest));
}

// Where the next episode can be, in the order to look: after the furthest one seen,
// then in the seasons that follow. An earlier gap is not where you are.
export function nextPlaces(diary) {
  const { watched, total, bySeason } = showProgress(diary);
  if (watched >= total) return [];

  const out = diary.seasons
    .filter((season) => season.season_number > 0 && bySeason.get(season.season_number).total > 0)
    .sort((a, b) => a.season_number - b.season_number);
  const reached = out.findLastIndex((season) => bySeason.get(season.season_number).watched > 0);
  const from = (index) => out.slice(index).map((season) => ({ seasonNumber: season.season_number, after: 0 }));
  if (reached < 0) return from(0);

  const season = out[reached];
  const progress = bySeason.get(season.season_number);
  if (progress.watched >= progress.total) return from(reached + 1);
  return [{ seasonNumber: season.season_number, after: highestSeen(season, diary) }, ...from(reached + 1)];
}

const outAfter = (episodes, after, today) =>
  episodes.filter((episode) => episode.episode_number > after && episode.air_date && episode.air_date <= today);

export function episodeAfter(episodes, after, today) {
  const [next] = outAfter(episodes, after, today).sort((a, b) => a.episode_number - b.episode_number);
  return next ?? null;
}

// How many are out from `place` on. `episodes` are those of its season.
export function episodesAhead(diary, { seasonNumber, after }, episodes) {
  const { bySeason } = showProgress(diary);
  const later = [...bySeason].filter(([number]) => number > seasonNumber);
  return later.reduce((all, [, progress]) => all + progress.total, outAfter(episodes, after, diary.today).length);
}

export function isNewEpisode(episode, today) {
  return (Date.parse(today) - Date.parse(episode.air_date)) / DAY_MS <= NEW_FOR_DAYS;
}
