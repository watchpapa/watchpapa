import { describe, it, expect, vi, afterEach } from "vitest";
import { content } from "../src/routes/content.js";
import { loadTop } from "../src/tmdb/top.js";
import { send } from "./helpers/request.js";
import { fakeTmdb, TMDB_ENV } from "./helpers/fakeTmdb.js";

afterEach(() => vi.unstubAllGlobals());

const TODAY = "2026-12-08";
const LOCALE = { language: "en-US", native: null };

// TMDB pages of twenty, numbered from 1, so page 2 starts at id 21.
const page = (url) => {
  const first = (Number(url.searchParams.get("page")) - 1) * 20;
  const results = Array.from({ length: 20 }, (_, i) => ({
    id: first + i + 1,
    title: `Film ${first + i + 1}`,
    name: `Show ${first + i + 1}`,
    release_date: "2000-01-01",
    vote_average: 9,
  }));
  return { results };
};

const load = (type) =>
  loadTop(TMDB_ENV, { type, locale: LOCALE, today: TODAY });

// Contract for the top 100 (tmdb/top.js):
// - the hundred best rated titles of TMDB, best first, each once
// - only titles with many votes (8000 for films, 2500 for shows) that came out at least a year ago
// - one list for everybody: never adult titles, whatever the visitor's settings
// - kept for a day
describe("top 100", () => {
  it.each([
    ["movie", "8000", "primary_release_date.lte"],
    ["tv", "2500", "first_air_date.lte"],
  ])("asks for well-known %s titles a year old", async (type, votes, date) => {
    const tmdb = fakeTmdb({ [`/3/discover/${type}`]: page });

    await load(type);

    expect(tmdb.query(0)).toMatchObject({
      sort_by: "vote_average.desc",
      "vote_count.gte": votes,
      [date]: "2025-12-08",
      include_adult: "false",
      language: "en-US",
    });
    expect(tmdb.query(0).without_keywords).toBeTruthy();
  });

  it("gives a hundred cards in TMDB's order", async () => {
    fakeTmdb({ "/3/discover/movie": page });

    const results = await load("movie");

    expect(results).toHaveLength(100);
    expect([results[0].id, results[99].id]).toEqual([1, 100]);
    expect(results[0]).toMatchObject({ type: "movie", title: "Film 1" });
  });

  it("lists a title once when it moved between two pages", async () => {
    const repeating = (url) => {
      const { results } = page(url);
      return url.searchParams.get("page") === "2"
        ? { results: [{ ...results[0], id: 20 }, ...results.slice(1)] }
        : { results };
    };
    fakeTmdb({ "/3/discover/movie": repeating });

    const ids = (await load("movie")).map((card) => card.id);

    expect(new Set(ids).size).toBe(100);
  });

  it.each([
    ["movie", "movie"],
    ["show", "tv"],
  ])("answers /top/%s, cached for a day", async (type, tmdbType) => {
    fakeTmdb({ [`/3/discover/${tmdbType}`]: page });

    const res = await send(content, `/top/${type}?include_adult=true`, {
      env: TMDB_ENV,
    });

    expect(res.headers.get("cache-control")).toContain("s-maxage=86400");
    expect((await res.json()).results[0].type).toBe(type);
  });

  it("refuses another type", async () => {
    const res = await send(content, "/top/person", { env: TMDB_ENV });

    expect(res.status).toBe(400);
  });
});
