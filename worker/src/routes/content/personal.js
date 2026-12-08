import { Hono } from "hono";
import { config, positiveInt } from "../../env.js";
import { readLocale } from "../../tmdb/locale.js";
import { loadCards } from "../../content/batch.js";
import { loadReleases } from "../../content/releases.js";
import { parseRecommendationRequest } from "../../content/recommendationRequest.js";
import { recommend } from "../../content/recommendations.js";
import { withJsonBody } from "../../requestBody.js";
import { publicCache } from "../../cacheHeaders.js";
import { BAD_REQUEST, OK } from "../../httpStatus.js";

// The routes whose input is the user's own lists, so they are POSTs.

export const personal = new Hono();

const BROWSER_SECONDS = 60;
const SECONDS_PER_HOUR = 3600;
const BATCH_CACHE_SECONDS = SECONDS_PER_HOUR;
const RELEASES_CACHE_HOURS = 6;
const RELEASES_CACHE_SECONDS = RELEASES_CACHE_HOURS * SECONDS_PER_HOUR;
const MONTHS_IN_YEAR = 12;

const cached = (c, body, ttl) =>
  c.json(body, OK, publicCache(ttl, BROWSER_SECONDS));

// { items: [{ type, id, showId?, seasonNumber?, episodeNumber? }] }
personal.post(
  "/batch",
  withJsonBody(async (c, body) => {
    const { batchMax, batchSubreqBudget: budget } = config(c.env);
    const items = (Array.isArray(body?.items) ? body.items : [])
      .slice(0, batchMax)
      .filter((item) => item !== null && typeof item === "object");
    if (items.length === 0) {
      return c.json({ cards: {}, missing: [] });
    }
    const loaded = await loadCards(c.env, readLocale(c), { items, budget });
    return cached(c, loaded, BATCH_CACHE_SECONDS);
  }),
);

const showIdsOf = (body, max) =>
  [
    ...new Set(
      (body?.showIds ?? []).filter((id) => Number.isInteger(id) && id > 0),
    ),
  ].slice(0, max);

// { showIds: number[], year, month }, month 1-12
personal.post(
  "/releases",
  withJsonBody(async (c, body) => {
    const showIds = showIdsOf(body, config(c.env).releasesMaxShows);
    const year = positiveInt(String(body?.year), null);
    const month = positiveInt(String(body?.month), null);
    if (!year || !month || month > MONTHS_IN_YEAR) {
      return c.json({ error: "Bad year/month" }, BAD_REQUEST);
    }
    const request = { showIds, year, month };
    const entries = await loadReleases(c.env, readLocale(c), request);
    return cached(c, { entries }, RELEASES_CACHE_SECONDS);
  }),
);

// The answer is the user's own, so it is never cached at the edge. The TMDB
// requests behind it are.
personal.post(
  "/recommendations",
  withJsonBody(async (c, body) => {
    const caps = config(c.env);
    const request = parseRecommendationRequest(
      body,
      caps.recommendationsMaxSeeds,
    );
    if (request.seeds.length === 0) {
      return c.json({ results: [] });
    }
    const answer = await recommend(c.env, readLocale(c), {
      request,
      maxChecks: caps.recommendationsProviderCheckMax,
    });
    const headers = { "Cache-Control": "private, max-age=60" };
    return c.json(answer, OK, headers);
  }),
);
