// Parse wrangler `vars` (all strings) into typed config with safe defaults.
// Every cap here is a wrangler var so the Free-plan limits can be raised on Paid
// without a code change.

// Used when a var is missing or unreadable.
const DEFAULTS = Object.freeze({
  BATCH_MAX: 18,
  BATCH_SUBREQ_BUDGET: 36,
  IMPORT_CHUNK_MAX: 10,
  RELEASES_MAX_SHOWS: 12,
  SITEMAP_PAGES: 8,
  RECOMMENDATIONS_MAX_SEEDS: 6,
  RECOMMENDATIONS_PROVIDER_CHECK_MAX: 15,
  SHOW_STATUS_BACKFILL_MAX: 20,
});

export function positiveInt(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

// The numeric caps.
function limits(env) {
  return {
    // Content batch hydration
    batchMax: positiveInt(env.BATCH_MAX, DEFAULTS.BATCH_MAX),
    batchSubreqBudget: positiveInt(
      env.BATCH_SUBREQ_BUDGET,
      DEFAULTS.BATCH_SUBREQ_BUDGET,
    ),
    // Import resolve chunking (each row may cost up to 2 subrequests)
    importChunkMax: positiveInt(
      env.IMPORT_CHUNK_MAX,
      DEFAULTS.IMPORT_CHUNK_MAX,
    ),
    // Calendar releases: shows resolved per request (frontend chunks the rest)
    releasesMaxShows: positiveInt(
      env.RELEASES_MAX_SHOWS,
      DEFAULTS.RELEASES_MAX_SHOWS,
    ),
    // Sitemap: TMDB list pages fetched per sitemap file
    sitemapPages: positiveInt(env.SITEMAP_PAGES, DEFAULTS.SITEMAP_PAGES),
    // Recommendations: seed titles fetched (1 subrequest each) + how many ranked
    // candidates get a watch/providers lookup when filtering by "my services".
    // Kept low enough that seeds + status backfill (below) + this always stays
    // under the Free-plan 50-subrequest ceiling in the same request.
    recommendationsMaxSeeds: positiveInt(
      env.RECOMMENDATIONS_MAX_SEEDS,
      DEFAULTS.RECOMMENDATIONS_MAX_SEEDS,
    ),
    recommendationsProviderCheckMax: positiveInt(
      env.RECOMMENDATIONS_PROVIDER_CHECK_MAX,
      DEFAULTS.RECOMMENDATIONS_PROVIDER_CHECK_MAX,
    ),
    // Show cards from list/discover/recommendations never carry `status` (TMDB
    // detail-only field) — backfilled with one extra /tv/{id} lookup per show,
    // capped here, so "Follow" can correctly detect an ended/canceled show.
    showStatusBackfillMax: positiveInt(
      env.SHOW_STATUS_BACKFILL_MAX,
      DEFAULTS.SHOW_STATUS_BACKFILL_MAX,
    ),
  };
}

export function config(env) {
  return {
    allowedOrigins: (env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    supabaseUrl: (env.SUPABASE_URL ?? "").replace(/\/$/, ""),
    tmdbKey: env.TMDB_API_KEY_SECRET ?? "",
    ...limits(env),
  };
}
