import { Hono } from "hono";
import { tmdbFetch } from "../../tmdb/client.js";
import { TTL } from "../../tmdb/lists.js";
import { readLocale } from "../../tmdb/locale.js";
import {
  normalizeCollection,
  normalizeEpisode,
  normalizeMovie,
  normalizePerson,
  normalizeSeason,
  normalizeShow,
} from "../../tmdb/normalize.js";
import { loadTitle } from "../../content/titleDetail.js";
import { loadCollection } from "../../content/collection.js";
import { positiveInt } from "../../env.js";
import { publicCache } from "../../cacheHeaders.js";
import { EMPTY_PAGE, readSearchQuery } from "../../searchQuery.js";
import { BAD_REQUEST, OK } from "../../httpStatus.js";

export const details = new Hono();

const BROWSER_SECONDS = 60;
const cached = (c, body, ttl) =>
  c.json(body, OK, publicCache(ttl, BROWSER_SECONDS));
const badId = (c) => c.json({ error: "Bad id" }, BAD_REQUEST);

const idOf = (c, name) => positiveInt(c.req.param(name), null);

// A season number may be 0 (the specials).
function seasonOf(c) {
  const number = Number.parseInt(c.req.param("n"), 10);
  return number >= 0 ? number : null;
}

// A route on one id: 400 when it is not a positive number.
const withId = (handle) => (c) => {
  const id = idOf(c, "id");
  return id ? handle(c, id, readLocale(c)) : badId(c);
};

const titleRoute = ({ path, ttl, ...request }) =>
  withId(async (c, id, locale) => {
    const title = await loadTitle(c.env, locale, {
      ...request,
      path: `${path}/${id}`,
      ttl,
    });
    return cached(c, title, ttl);
  });

details.get(
  "/movie/:id",
  titleRoute({
    path: "/movie",
    ttl: TTL.movie,
    append: "credits,release_dates,keywords,watch/providers",
    englishAppend: "release_dates,keywords",
    normalize: normalizeMovie,
  }),
);

details.get(
  "/show/:id",
  titleRoute({
    path: "/tv",
    ttl: TTL.show,
    append: "aggregate_credits,keywords,watch/providers,content_ratings",
    englishAppend: "keywords",
    normalize: normalizeShow,
  }),
);

details.get("/show/:id/season/:n", async (c) => {
  const id = idOf(c, "id");
  const season = seasonOf(c);
  if (!id || season === null) {
    return badId(c);
  }
  const raw = await tmdbFetch(
    c.env,
    `/tv/${id}/season/${season}`,
    {},
    { ttl: TTL.season, language: readLocale(c).language },
  );
  return cached(c, normalizeSeason(raw, id), TTL.season);
});

details.get("/show/:id/season/:n/episode/:m", async (c) => {
  const id = idOf(c, "id");
  const season = seasonOf(c);
  const episode = idOf(c, "m");
  if (!id || season === null || !episode) {
    return badId(c);
  }
  const raw = await tmdbFetch(
    c.env,
    `/tv/${id}/season/${season}/episode/${episode}`,
    { append_to_response: "credits" },
    { ttl: TTL.episode, language: readLocale(c).language },
  );
  return cached(c, normalizeEpisode(raw, id), TTL.episode);
});

details.get(
  "/person/:id",
  withId(async (c, id, locale) => {
    const raw = await tmdbFetch(
      c.env,
      `/person/${id}`,
      { append_to_response: "combined_credits" },
      { ttl: TTL.person, language: locale.language },
    );
    const person = normalizePerson(raw, { native: locale.native });
    return cached(c, person, TTL.person);
  }),
);

details.get(
  "/collection/:id",
  withId(async (c, id, locale) => {
    const raw = await loadCollection(c.env, id, locale.language);
    return cached(c, normalizeCollection(raw, locale), TTL.collection);
  }),
);

const collectionResult = (row) => ({
  type: "collection",
  id: row.id,
  name: row.name ?? "",
  poster_path: row.poster_path ?? null,
  backdrop_path: row.backdrop_path ?? null,
});

// TMDB has no list of all collections, only a search, so the /collections page
// shows a prompt until the user types.
details.get("/search/collections", async (c) => {
  const { query, isTooShort, isTooLong } = readSearchQuery(c);
  if (isTooShort) {
    return c.json(EMPTY_PAGE);
  }
  if (isTooLong) {
    return c.json({ error: "Query too long" }, BAD_REQUEST);
  }
  const page = positiveInt(c.req.query("page"), 1);
  const raw = await tmdbFetch(
    c.env,
    "/search/collection",
    { query, page },
    { ttl: TTL.search, language: readLocale(c).language },
  );
  const body = {
    results: (raw.results ?? []).map(collectionResult),
    page: raw.page ?? page,
    total_pages: raw.total_pages ?? 1,
  };
  return cached(c, body, TTL.search);
});
