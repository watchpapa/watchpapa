// Shared builder for every TMDB /discover/{movie,tv} call: the coming-soon rows,
// the "Available on your services" row, the discover-backed popular/top-rated list
// kinds (see tmdb/lists.js), and the standalone /api/content/discover/:type route.
// Centralizing this keeps NSFW exclusion, adult forwarding, and provider params
// consistent everywhere discover is used.

import { filterNsfw, withKeywordsParam, withoutKeywordsParam } from "./nsfw.js";
import { TTL } from "./lists.js";
import { tmdbFetch } from "./client.js";
import { toCard } from "./cards.js";
import { yearOf } from "./fields.js";
import { pickRegionalRelease } from "./regional.js";
import { config } from "../env.js";

const PROVIDER_ID_RE = /^\d+(\|\d+)*$/;
const REGION_RE = /^[A-Z]{2}$/;
const MONETIZATION_VALUES = new Set(["flatrate", "free", "ads", "rent", "buy"]);
const MAX_PROVIDER_IDS = 50;
// TMDB release types 2 and 3: limited and wide theatrical.
const THEATRICAL_RELEASE_TYPES = "2|3";

// "8|337" -> [8, 337]; invalid -> [].
export function parseProviderIds(raw) {
  if (!raw || !PROVIDER_ID_RE.test(raw)) {
    return [];
  }
  return raw
    .split("|")
    .map((id) => Number.parseInt(id, 10))
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, MAX_PROVIDER_IDS);
}

// Keeps the known values; "" when there are none.
export function parseMonetization(raw) {
  return (raw || "")
    .split("|")
    .filter((value) => MONETIZATION_VALUES.has(value))
    .join("|");
}

export function isValidRegion(raw) {
  return typeof raw === "string" && REGION_RE.test(raw);
}

// The sort control of the /adult page. "rated" has a vote floor so a title with
// two 10/10 votes does not top the list.
const RATED_MIN_VOTES = 20;
const DISCOVER_SORTS = {
  popular: { movie: "popularity.desc", tv: "popularity.desc" },
  rated: {
    movie: "vote_average.desc",
    tv: "vote_average.desc",
    minVotes: RATED_MIN_VOTES,
  },
  newest: { movie: "primary_release_date.desc", tv: "first_air_date.desc" },
};

// Unknown or empty -> null, and the caller keeps the default sort.
export function parseDiscoverSort(raw) {
  return raw && Object.hasOwn(DISCOVER_SORTS, raw) ? raw : null;
}

const sortSpecOf = (sort) => (sort ? DISCOVER_SORTS[sort] : null);

const sortByOf = ({ type, sort, extraParams }) =>
  extraParams?.sort_by ?? sortSpecOf(sort)?.[type] ?? "popularity.desc";

function baseParams(request) {
  const { type, locale, page = 1, withGenres, extraParams, sort } = request;
  const minVotes = sortSpecOf(sort)?.minVotes;
  return {
    page,
    include_adult: locale.includeAdult,
    sort_by: sortByOf(request),
    with_genres: withGenres || undefined,
    ...extraParams,
    ...(minVotes && { "vote_count.gte": minVotes }),
    ...(type === "movie" && locale.region && { region: locale.region }),
  };
}

// `adultOnly` asks for the curated keywords instead of excluding them. With
// adult content off both are sent, which matches nothing: no separate check.
function keywordParams({ locale, adultOnly, keywordIds }) {
  return {
    ...(adultOnly && { with_keywords: keywordIds ?? withKeywordsParam() }),
    ...(!locale.includeAdult && { without_keywords: withoutKeywordsParam() }),
  };
}

// With a region, the plain release date lines up with the regional dates shown
// elsewhere; without one, TMDB's primary date.
function upcomingParams({ type, locale, today }) {
  if (type !== "movie") {
    return { "first_air_date.gte": today };
  }
  const dateKey = locale.region
    ? "release_date.gte"
    : "primary_release_date.gte";
  return { [dateKey]: today, with_release_type: THEATRICAL_RELEASE_TYPES };
}

function providerParams({ providerIds, watchRegion, monetization }) {
  if (!providerIds?.length || !watchRegion) {
    return {};
  }
  return {
    with_watch_providers: providerIds.join("|"),
    watch_region: watchRegion,
    ...(monetization && { with_watch_monetization_types: monetization }),
  };
}

const todayUtc = () => new Date().toISOString().slice(0, "YYYY-MM-DD".length);

// The query of a /discover call. `request` is { type, locale, page, withGenres,
// upcoming, extraParams, providerIds, watchRegion, monetization, adultOnly,
// keywordIds, sort, today }; only type and locale are required. The key order is
// fixed, because it is part of the edge cache key.
export function discoverParams(request) {
  const { upcoming, today = todayUtc() } = request;
  return {
    ...baseParams(request),
    ...keywordParams(request),
    ...(upcoming && upcomingParams({ ...request, today })),
    ...providerParams(request),
  };
}

// List, discover and recommendation rows never carry a show's `status`, and
// without it the frontend cannot stop someone following an ended show. One extra
// /tv/{id} lookup per card fills it in (edge-cached), capped by `maxChecks` for
// the subrequest budget. `idKey` is "tmdbId" for search results. Changes `cards`.
export async function backfillShowStatus(env, cards, options) {
  const { language, maxChecks, idKey = "id" } = options;
  const targets = cards
    .filter((card) => card.type === "show" && (card.status ?? null) === null)
    .slice(0, maxChecks);
  const details = await Promise.all(
    targets.map((card) =>
      tmdbFetch(
        env,
        `/tv/${card[idKey]}`,
        {},
        { ttl: TTL.show, language },
      ).catch(() => null),
    ),
  );
  const byId = new Map(targets.map((card, i) => [card[idKey], details[i]]));
  for (const card of cards) {
    const show = byId.get(card[idKey]);
    if (show) {
      card.status = show.status ?? null;
      card.in_production = show.in_production ?? null;
      card.last_air_date = show.last_air_date || null;
    }
  }
}

// A discover page holds 20 films. No retries, so the lookups stay within the budget.
const MAX_RELEASE_CHECKS = 20;

// The date the title page would show, or null if TMDB cannot say.
const regionalDate = (env, movieId, region) =>
  tmdbFetch(
    env,
    `/movie/${movieId}/release_dates`,
    {},
    { ttl: TTL.movie, retries: 0 },
  )
    .then((dates) => pickRegionalRelease(dates, region)?.date ?? null)
    .catch(() => null);

// TMDB's regional "upcoming" also matches films released there before, and lists them
// under that old date: re-releases, and limited releases that go wide later. Only the
// latter are still to come.
// `today` is set only for such a request; every other list passes through.
async function stillToCome(env, cards, { region, today }) {
  if (!today) {
    return cards;
  }
  const hasPassed = (card) => Boolean(card.date) && card.date < today;
  const targets = cards.filter(hasPassed).slice(0, MAX_RELEASE_CHECKS);
  const dates = await Promise.all(
    targets.map((card) => regionalDate(env, card.id, region)),
  );
  const byId = new Map(targets.map((card, i) => [card.id, dates[i]]));
  return cards.flatMap((card) => {
    if (!hasPassed(card)) {
      return [card];
    }
    const date = byId.get(card.id);
    return date && date >= today ? [{ ...card, date, year: yearOf(date) }] : [];
  });
}

// A discover call in the shape /list/:kind and /discover/:type answer.
export async function runDiscover(env, { type, params, locale }) {
  const raw = await tmdbFetch(env, `/discover/${type}`, params, {
    ttl: TTL.discover,
    language: locale.language,
  });
  const cardType = type === "tv" ? "show" : "movie";
  const { native, region } = locale;
  const cards = filterNsfw(
    raw.results ?? [],
    locale.includeAdult,
    type === "tv" ? "tv" : "movie",
  ).map((row) => toCard(cardType, row, { native, region }));
  // Only a request for upcoming movies in a region sends this date.
  const today = params["release_date.gte"];
  const results = await stillToCome(env, cards, { region, today });
  if (cardType === "show") {
    await backfillShowStatus(env, results, {
      language: locale.language,
      maxChecks: config(env).showStatusBackfillMax,
    });
  }
  return {
    page: raw.page ?? params.page ?? 1,
    total_pages: raw.total_pages ?? 1,
    results,
  };
}
