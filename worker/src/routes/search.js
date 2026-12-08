import { Hono } from "hono";
import { config, positiveInt } from "../env.js";
import { tmdbFetch } from "../tmdb/client.js";
import { TTL } from "../tmdb/lists.js";
import { readLocale } from "../tmdb/locale.js";
import { normalizeSearchResults } from "../tmdb/searchResults.js";
import { backfillShowStatus } from "../tmdb/discover.js";
import { publicCache } from "../cacheHeaders.js";
import { EMPTY_PAGE, readSearchQuery } from "../searchQuery.js";
import { BAD_REQUEST, OK } from "../httpStatus.js";

// GET /api/search?q=&page= (and the locale params). TMDB's /search/multi gives
// movies, shows and people in one list, ordered by relevance, with pages.

export const search = new Hono();

const BROWSER_SECONDS = 30;

async function findTitles(env, locale, { query, page }) {
  const { includeAdult, language, native } = locale;
  const raw = await tmdbFetch(
    env,
    "/search/multi",
    { query, page, include_adult: includeAdult },
    { ttl: TTL.search, language },
  );
  const results = normalizeSearchResults(raw, includeAdult, { native });
  // Search rows carry no `status`, which following a show depends on.
  await backfillShowStatus(env, results, {
    language,
    maxChecks: config(env).showStatusBackfillMax,
    idKey: "tmdbId",
  });
  return {
    results,
    page: raw.page ?? page,
    total_pages: raw.total_pages ?? 1,
  };
}

search.get("/", async (c) => {
  const { query, isTooShort, isTooLong } = readSearchQuery(c);
  if (isTooShort) {
    return c.json(EMPTY_PAGE);
  }
  if (isTooLong) {
    return c.json({ error: "Query too long" }, BAD_REQUEST);
  }
  const page = positiveInt(c.req.query("page"), 1);
  const found = await findTitles(c.env, readLocale(c), { query, page });
  return c.json(found, OK, publicCache(TTL.search, BROWSER_SECONDS));
});
