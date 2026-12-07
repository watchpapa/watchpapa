import { describe, it, expect } from "vitest";
import { config } from "../src/env.js";

// Contract for config(env): wrangler vars are strings. A missing, unreadable,
// zero or negative number falls back to the default. Never throws.
describe("config", () => {
  it("has a default for every setting", () => {
    expect(config({})).toEqual({
      allowedOrigins: [],
      supabaseUrl: "",
      tmdbKey: "",
      batchMax: 18,
      batchSubreqBudget: 36,
      importChunkMax: 10,
      releasesMaxShows: 12,
      sitemapPages: 8,
      recommendationsMaxSeeds: 6,
      recommendationsProviderCheckMax: 15,
      showStatusBackfillMax: 20,
    });
  });

  it("reads every number from its own variable", () => {
    const settings = config({
      BATCH_MAX: "1",
      BATCH_SUBREQ_BUDGET: "2",
      IMPORT_CHUNK_MAX: "3",
      RELEASES_MAX_SHOWS: "4",
      SITEMAP_PAGES: "5",
      RECOMMENDATIONS_MAX_SEEDS: "6",
      RECOMMENDATIONS_PROVIDER_CHECK_MAX: "7",
      SHOW_STATUS_BACKFILL_MAX: "8",
    });

    expect(settings).toMatchObject({
      batchMax: 1,
      batchSubreqBudget: 2,
      importChunkMax: 3,
      releasesMaxShows: 4,
      sitemapPages: 5,
      recommendationsMaxSeeds: 6,
      recommendationsProviderCheckMax: 7,
      showStatusBackfillMax: 8,
    });
  });

  it.each(["", "abc", "0", "-3"])("falls back for %j", (value) => {
    expect(config({ BATCH_MAX: value }).batchMax).toBe(18);
  });

  it("splits and trims the allowed origins", () => {
    const env = { ALLOWED_ORIGINS: " https://a.test, ,https://b.test " };

    expect(config(env).allowedOrigins).toEqual([
      "https://a.test",
      "https://b.test",
    ]);
  });

  it("drops the trailing slash of the Supabase URL", () => {
    const env = { SUPABASE_URL: "https://project.supabase.test/" };

    expect(config(env).supabaseUrl).toBe("https://project.supabase.test");
  });
});
