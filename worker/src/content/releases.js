// POST /releases: the episodes of the followed shows that air in one month.
// Bounded to the show itself and two seasons per show.

import { tmdbFetch } from "../tmdb/client.js";
import { orNullWhenUnknown } from "./unknown.js";
import { TTL } from "../tmdb/lists.js";

const SEASONS_PER_SHOW = 2;

const twoDigits = (number) => String(number).padStart(2, "0");

// The first and last day of the month, as YYYY-MM-DD.
export function monthBounds(year, month) {
  // Day 0 of the next month is the last day of this one.
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = `${year}-${twoDigits(month)}`;
  return { start: `${prefix}-01`, end: `${prefix}-${twoDigits(lastDay)}` };
}

// A show that ended before the month, with nothing announced in it.
function isOver(show, { start, end }) {
  const next = show.next_episode_to_air?.air_date ?? null;
  const hasEnded = show.last_air_date && show.last_air_date < start;
  return hasEnded && (!next || next > end);
}

// The newest seasons that have started by the end of the month; 0 is specials.
const seasonsToRead = (show, { end }) =>
  (show.seasons ?? [])
    .filter((season) => season.season_number > 0)
    .filter((season) => !season.air_date || season.air_date <= end)
    .sort((a, b) => b.season_number - a.season_number)
    .slice(0, SEASONS_PER_SHOW);

const isInMonth = (date, { start, end }) =>
  Boolean(date) && date >= start && date <= end;

const entryFor = ({ showId, show, season }, episode) => ({
  type: "episode",
  showId,
  showName: show.name ?? "",
  seasonNumber: episode.season_number ?? season.season_number,
  episodeNumber: episode.episode_number,
  name: episode.name ?? "",
  runtime: episode.runtime ?? null,
});

async function showReleases({ env, language, bounds }, showId) {
  const get = (path, params, ttl) =>
    orNullWhenUnknown(tmdbFetch(env, path, params, { ttl, language }));
  // The same request as POST /batch, so they share a cache entry.
  const params = { append_to_response: "keywords" };
  const show = await get(`/tv/${showId}`, params, TTL.show);
  if (!show || isOver(show, bounds)) {
    return [];
  }
  const seasons = await Promise.all(
    seasonsToRead(show, bounds).map((season) =>
      get(`/tv/${showId}/season/${season.season_number}`, {}, TTL.season),
    ),
  );
  // Array.from also takes the "" that stands for no list.
  return seasons.filter(Boolean).flatMap((season) =>
    Array.from(season.episodes ?? [])
      .filter((episode) => isInMonth(episode.air_date, bounds))
      .map((episode) => [
        episode.air_date,
        entryFor({ showId, show, season }, episode),
      ]),
  );
}

// Returns { "YYYY-MM-DD": [entry] }.
export async function loadReleases(env, locale, { showIds, year, month }) {
  const context = {
    env,
    language: locale.language,
    bounds: monthBounds(year, month),
  };
  const perShow = await Promise.all(
    showIds.map((showId) => showReleases(context, showId)),
  );
  const entries = {};
  for (const [date, entry] of perShow.flat()) {
    (entries[date] ??= []).push(entry);
  }
  return entries;
}
