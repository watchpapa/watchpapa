// "Suggested for you", built only on TMDB's own per-title recommendations: the
// titles recommended for the user's seeds are tallied and ranked together with
// genre overlap and popularity (tmdb/recommend.js).

import { tmdbFetch } from "../tmdb/client.js";
import { TTL } from "../tmdb/lists.js";
import { isNsfw } from "../tmdb/nsfw.js";
import { toCard } from "../tmdb/cards.js";
import { backfillShowStatus } from "../tmdb/discover.js";
import { addToProfile, scoreCandidate, topGenres } from "../tmdb/recommend.js";
import { titleKey } from "./recommendationRequest.js";

const DISPLAY_CAP = 24;
const CANDIDATE_POOL = 40;
// For a seed the user did not rate.
const DEFAULT_SEED_WEIGHT = 6;
const RATING_SCALE = 10;
const GENRES_FOR_POPULAR = 3;
const POPULAR_MIN_VOTES = 100;

const tmdbType = (type) => (type === "show" ? "tv" : "movie");

function createTally(excluded) {
  const candidates = new Map();
  return {
    add(type, row, score) {
      const key = titleKey(type, row.id);
      if (excluded.has(key)) {
        return;
      }
      const known = candidates.get(key);
      if (known) {
        known.recScore += score;
        return;
      }
      candidates.set(key, {
        type,
        id: row.id,
        raw: row,
        recScore: score,
        popularity: row.popularity ?? 0,
      });
    },
    all: () => [...candidates.values()],
  };
}

const weightOf = ({ weight }) =>
  Number.isFinite(weight) && weight > 0 ? weight : DEFAULT_SEED_WEIGHT;

// A source that fails is left out: the others still give suggestions.
async function resultsOf({ env, language }, path, params) {
  try {
    const options = { ttl: TTL.discover, language };
    const answer = await tmdbFetch(env, path, params, options);
    return answer?.results ?? [];
  } catch {
    return [];
  }
}

async function addFromSeeds(context, { seeds, page }) {
  await Promise.all(
    seeds.map(async (seed) => {
      const path = `/${tmdbType(seed.type)}/${seed.id}/recommendations`;
      const rows = await resultsOf(context, path, { page });
      const weight = weightOf(seed);
      for (const row of rows) {
        addToProfile(context.profiles[seed.type], row.genre_ids, weight);
        context.tally.add(seed.type, row, weight / RATING_SCALE);
      }
    }),
  );
}

// What is popular in the genres the seeds led to; ranks on those two alone.
async function addPopular(context, { page }) {
  await Promise.all(
    ["movie", "show"].map(async (type) => {
      const genres = topGenres(context.profiles[type], GENRES_FOR_POPULAR);
      if (genres.length === 0) {
        return;
      }
      const rows = await resultsOf(context, `/discover/${tmdbType(type)}`, {
        with_genres: genres.join("|"),
        sort_by: "popularity.desc",
        "vote_count.gte": POPULAR_MIN_VOTES,
        include_adult: false,
        page,
      });
      for (const row of rows) {
        context.tally.add(type, row, 0);
      }
    }),
  );
}

function rank(candidates, { includeAdult, profiles }) {
  const scoreOf = ({ type, raw, recScore, popularity }) =>
    scoreCandidate(
      { recScore, genres: raw.genre_ids, popularity },
      profiles[type],
    );
  return candidates
    .filter((c) => includeAdult || !isNsfw(c.raw, tmdbType(c.type)))
    .map((candidate) => ({ ...candidate, score: scoreOf(candidate) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, CANDIDATE_POOL);
}

const OFFERS_AT_NO_EXTRA_COST = ["flatrate", "free", "ads"];

function isOnServices(title, { watchRegion, providers }) {
  const offers = title?.["watch/providers"]?.results?.[watchRegion];
  const ids = new Set(
    OFFERS_AT_NO_EXTRA_COST.flatMap((offer) => offers?.[offer] ?? []).map(
      (provider) => provider.provider_id,
    ),
  );
  return providers.some((id) => ids.has(id));
}

// One lookup per candidate, one after another, until the row is full or the
// allowed number of checks is used up.
async function findOnServices(context, candidates, request) {
  const { env, language, cardLocale, maxChecks } = context;
  const found = [];
  for (const candidate of candidates.slice(0, maxChecks)) {
    if (found.length >= DISPLAY_CAP) {
      break;
    }
    try {
      const title = await tmdbFetch(
        env,
        `/${tmdbType(candidate.type)}/${candidate.id}`,
        { append_to_response: "watch/providers" },
        { ttl: TTL.movie, language },
      );
      if (isOnServices(title, request)) {
        // The full title has a `status`, so no backfill is needed.
        found.push(toCard(candidate.type, title, cardLocale));
      }
    } catch {
      // Skip this candidate.
    }
  }
  return found;
}

// Returns { results } and, when providers were asked for, resultsOnMyServices.
export async function recommend(env, locale, { request, maxChecks }) {
  const context = {
    env,
    language: locale.language,
    cardLocale: { native: locale.native, region: locale.region },
    maxChecks,
    tally: createTally(request.excluded),
    profiles: { movie: new Map(), show: new Map() },
  };
  await addFromSeeds(context, request);
  await addPopular(context, request);

  const { includeAdult } = locale;
  const ranked = rank(context.tally.all(), {
    includeAdult,
    profiles: context.profiles,
  });
  const results = ranked
    .slice(0, DISPLAY_CAP)
    .map((c) => toCard(c.type, c.raw, context.cardLocale));
  await backfillShowStatus(env, results, {
    language: locale.language,
    maxChecks: DISPLAY_CAP,
  });
  if (!request.wantsProviders) {
    return { results };
  }
  const resultsOnMyServices = await findOnServices(context, ranked, request);
  return { results, resultsOnMyServices };
}
