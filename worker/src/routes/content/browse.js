import { Hono } from "hono";
import { config, positiveInt } from "../../env.js";
import { tmdbFetch } from "../../tmdb/client.js";
import { LIST_KINDS, TTL } from "../../tmdb/lists.js";
import { readLocale } from "../../tmdb/locale.js";
import {
  backfillShowStatus,
  discoverParams,
  isValidRegion,
  parseDiscoverSort,
  parseMonetization,
  parseProviderIds,
  runDiscover,
} from "../../tmdb/discover.js";
import {
  filterNsfw,
  NSFW_CATEGORIES,
  parseNsfwKeywordIds,
} from "../../tmdb/nsfw.js";
import { toCard } from "../../tmdb/cards.js";
import { loadTop } from "../../tmdb/top.js";
import { BAD_REQUEST, NOT_FOUND } from "../../httpStatus.js";
import { cached } from "./cached.js";

export const browse = new Hono();

// A list served by TMDB's own list endpoint.
async function plainList(env, spec, { page, locale }) {
  const { native, region, language, includeAdult } = locale;
  const raw = await tmdbFetch(
    env,
    spec.path,
    {
      page,
      include_adult: includeAdult,
      region: spec.regional ? region : undefined,
    },
    { ttl: spec.ttl, language },
  );
  const results = filterNsfw(
    raw.results ?? [],
    includeAdult,
    spec.media === "show" ? "tv" : "movie",
  ).map((row) => toCard(spec.media, row, { native, region }));
  if (spec.media === "show") {
    await backfillShowStatus(env, results, {
      language,
      maxChecks: config(env).showStatusBackfillMax,
    });
  }
  return {
    page: raw.page ?? page,
    total_pages: raw.total_pages ?? 1,
    results,
  };
}

// A list TMDB's list endpoints cannot filter, served by /discover.
function discoverList(env, spec, { page, locale }) {
  const { type, params: extraParams } = spec.discover;
  const params = discoverParams({ type, page, locale, extraParams });
  return runDiscover(env, { type, params, locale });
}

browse.get("/list/:kind", async (c) => {
  const spec = LIST_KINDS[c.req.param("kind")];
  if (!spec) {
    return c.json({ error: "Unknown list kind" }, NOT_FOUND);
  }
  const request = {
    page: positiveInt(c.req.query("page"), 1),
    locale: readLocale(c),
  };
  const load = spec.discover ? discoverList : plainList;
  return cached(c, await load(c.env, spec, request), spec.ttl);
});

function discoverRequest(c, type) {
  const locale = readLocale(c);
  // The /adult page: only the curated keywords, or one category of them.
  const adultOnly = c.req.query("adult_only") === "1";
  return {
    type,
    locale,
    page: positiveInt(c.req.query("page"), 1),
    withGenres: c.req.query("with_genres"),
    upcoming: c.req.query("upcoming") === "1",
    providerIds: parseProviderIds(c.req.query("with_watch_providers") ?? ""),
    watchRegion: c.req.query("watch_region") || locale.region || undefined,
    monetization: parseMonetization(
      c.req.query("with_watch_monetization_types") ?? "",
    ),
    adultOnly,
    keywordIds: adultOnly
      ? parseNsfwKeywordIds(c.req.query("keyword") ?? "")
      : null,
    sort: parseDiscoverSort(c.req.query("sort") ?? ""),
  };
}

browse.get("/discover/:type", async (c) => {
  const type = c.req.param("type");
  if (type !== "movie" && type !== "tv") {
    return c.json({ error: "Bad type" }, BAD_REQUEST);
  }
  const request = discoverRequest(c, type);
  const { providerIds, watchRegion, locale } = request;
  if (providerIds.length > 0 && !isValidRegion(watchRegion ?? "")) {
    const error = "with_watch_providers requires a valid watch_region";
    return c.json({ error }, BAD_REQUEST);
  }
  const params = discoverParams(request);
  const list = await runDiscover(c.env, { type, params, locale });
  return cached(c, list, TTL.discover);
});

const TOP_TYPES = { movie: "movie", show: "tv" };

browse.get("/top/:type", async (c) => {
  const type = TOP_TYPES[c.req.param("type")];
  if (!type) {
    return c.json({ error: "Bad type" }, BAD_REQUEST);
  }
  const results = await loadTop(c.env, {
    type,
    locale: readLocale(c),
    today: new Date().toISOString().slice(0, "YYYY-MM-DD".length),
  });
  return cached(c, { results }, TTL.top);
});

// The category filter of the /adult page; fixed, so cached for long.
browse.get("/adult/categories", (c) =>
  cached(c, { categories: NSFW_CATEGORIES }, TTL.genres),
);
