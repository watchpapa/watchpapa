import { tmdbFetch, TmdbNotFound } from "../tmdb/client.js";
import { TTL } from "../tmdb/lists.js";
import {
  normalizeCollection,
  normalizeEpisode,
  normalizeMovie,
  normalizePerson,
  normalizeSeason,
  normalizeShow,
} from "../tmdb/normalize.js";

// An id of 0 names nothing.
function requireId(digits) {
  const id = Number.parseInt(digits, 10);
  if (!(id > 0)) {
    throw new TmdbNotFound();
  }
  return id;
}

async function movie({ get, locale }, [id]) {
  const raw = await get(`/movie/${requireId(id)}`, TTL.movie);
  return { movie: normalizeMovie(raw, locale) };
}

async function show({ get, locale }, [id]) {
  const raw = await get(`/tv/${requireId(id)}`, TTL.show);
  return { show: normalizeShow(raw, locale) };
}

// Season 0 holds a show's specials, so any number is a season.
async function season({ get, locale }, [id, number]) {
  const showId = requireId(id);
  const seasonNumber = Number.parseInt(number, 10);
  const [showRaw, seasonRaw] = await Promise.all([
    get(`/tv/${showId}`, TTL.show),
    get(`/tv/${showId}/season/${seasonNumber}`, TTL.season),
  ]);
  return {
    season: normalizeSeason(seasonRaw, showId),
    show: normalizeShow(showRaw, locale),
  };
}

async function episode({ get, locale }, [id, number, episodeDigits]) {
  const showId = requireId(id);
  const episodeNumber = requireId(episodeDigits);
  const seasonPath = `/tv/${showId}/season/${Number.parseInt(number, 10)}`;
  const [showRaw, seasonRaw, episodeRaw] = await Promise.all([
    get(`/tv/${showId}`, TTL.show),
    get(seasonPath, TTL.season),
    get(`${seasonPath}/episode/${episodeNumber}`, TTL.episode),
  ]);
  return {
    episode: normalizeEpisode(episodeRaw, showId),
    season: normalizeSeason(seasonRaw, showId),
    show: normalizeShow(showRaw, locale),
  };
}

async function person({ get, locale }, [id]) {
  const raw = await get(`/person/${requireId(id)}`, TTL.person);
  return { person: normalizePerson(raw, { native: locale.native }) };
}

async function collection({ get, locale }, [id]) {
  const raw = await get(`/collection/${requireId(id)}`, TTL.collection);
  return { collection: normalizeCollection(raw, locale) };
}

// Mirrors the content paths in Frontend/functions/_middleware.js.
const CONTENT_PAGES = [
  ["movie", /^\/movies\/(\d+)$/, movie],
  ["show", /^\/shows\/(\d+)$/, show],
  ["season", /^\/shows\/(\d+)\/seasons\/(\d+)$/, season],
  ["episode", /^\/shows\/(\d+)\/seasons\/(\d+)\/episodes\/(\d+)$/, episode],
  ["person", /^\/people\/(\d+)$/, person],
  ["collection", /^\/collections\/(\d+)$/, collection],
];

// { kind, payload } for a content path, null when the path is none.
export async function loadContentPage({ env, locale }, path) {
  const get = (tmdbPath, ttl) =>
    tmdbFetch(env, tmdbPath, {}, { ttl, language: locale.language });
  for (const [kind, pattern, load] of CONTENT_PAGES) {
    const match = pattern.exec(path);
    if (match) {
      const loaded = await load({ get, locale }, match.slice(1));
      return { kind, payload: { ...loaded, path } };
    }
  }
  return null;
}
