import { describe, it, expect, vi, afterEach } from "vitest";
import { content } from "../src/routes/content.js";
import { send } from "./helpers/request.js";
import { fakeTmdb, TMDB_ENV } from "./helpers/fakeTmdb.js";

const get = (path, env = {}) =>
  send(content, path, { env: { ...TMDB_ENV, ...env } });

afterEach(() => vi.unstubAllGlobals());

// Contract for the reference lists:
// - both halves are fetched; a half that fails is empty, not an error
// - regions and countries are sorted by their English name
describe("reference lists", () => {
  it.each([
    {
      path: "/genres",
      tmdbPath: "/3/genre/movie/list",
      answer: { genres: [1] },
      body: { movie: [1], tv: [] },
    },
    {
      path: "/certifications",
      tmdbPath: "/3/certification/movie/list",
      answer: { certifications: { US: [] } },
      body: { movie: { US: [] }, tv: {} },
    },
  ])(
    "$path survives a failing half",
    async ({ path, tmdbPath, answer, body }) => {
      fakeTmdb({ [tmdbPath]: answer });

      const res = await get(path);

      expect(await res.json()).toEqual(body);
    },
  );

  const country = (code, name) => ({
    iso_3166_1: code,
    english_name: name,
    native_name: name,
  });
  const unsorted = [country("PL", "Poland"), country("AT", "Austria")];

  it("sorts the watch regions", async () => {
    fakeTmdb({ "/3/watch/providers/regions": { results: unsorted } });

    const res = await get("/watch/regions");

    const { regions } = await res.json();
    expect(regions.map((r) => r.code)).toEqual(["AT", "PL"]);
  });

  it("gives languages and sorted countries", async () => {
    fakeTmdb({
      "/3/configuration/primary_translations": ["pl-PL"],
      "/3/configuration/countries": unsorted,
    });

    const res = await get("/config/locales");

    const body = await res.json();
    expect(body.languages).toEqual(["pl-PL"]);
    expect(body.countries.map((c) => c.code)).toEqual(["AT", "PL"]);
  });

  it("lists the adult categories without asking TMDB", async () => {
    const tmdb = fakeTmdb();

    const res = await get("/adult/categories");

    expect((await res.json()).categories.length).toBeGreaterThan(0);
    expect(tmdb.asked).toEqual([]);
  });
});

// Contract for GET /watch/providers:
// - a region is required; type is movie, tv or all
// - each provider once, with its best priority in the region, best first
describe("GET /watch/providers", () => {
  const provider = (id, priority) => ({
    provider_id: id,
    provider_name: `p${id}`,
    display_priorities: { PL: priority },
  });

  it.each(["", "?region=pl", "?region=PL&type=x"])("rejects %j", async (q) => {
    fakeTmdb();

    const res = await get(`/watch/providers${q}`);

    expect(res.status).toBe(400);
  });

  it("merges movie and show providers", async () => {
    fakeTmdb({
      "/3/watch/providers/movie": {
        results: [provider(8, 5), provider(9, 2)],
      },
      "/3/watch/providers/tv": { results: [provider(8, 1)] },
    });

    const res = await get("/watch/providers?region=PL");

    expect(await res.json()).toEqual({
      region: "PL",
      providers: [
        { id: 8, name: "p8", logo_path: null, priority: 1 },
        { id: 9, name: "p9", logo_path: null, priority: 2 },
      ],
    });
  });

  it.each([
    ["movie", ["/3/watch/providers/movie"]],
    ["tv", ["/3/watch/providers/tv"]],
  ])("asks only for %s", async (type, paths) => {
    const tmdb = fakeTmdb();

    await get(`/watch/providers?region=PL&type=${type}`);

    expect(tmdb.paths()).toEqual(paths);
  });
});

// Contract for GET /list/:kind and /discover/:type:
// - an unknown kind is 404, an unknown type 400
// - adult titles are left out unless asked for
// - show cards without a status get it from the show itself, up to a cap
// - a provider filter needs a valid region
describe("browsing", () => {
  const shows = { results: [{ id: 1 }, { id: 2 }, { id: 3, adult: true }] };

  it.each([
    ["/list/nope", 404, "Unknown list kind"],
    ["/discover/person", 400, "Bad type"],
    [
      "/discover/tv?with_watch_providers=8",
      400,
      "with_watch_providers requires a valid watch_region",
    ],
  ])("refuses %s", async (path, status, error) => {
    fakeTmdb();

    const res = await get(path);

    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error });
  });

  it.each(["/list/shows-popular", "/discover/tv"])(
    "fills in the status on %s",
    async (path) => {
      const tmdb = fakeTmdb({
        "/3/trending/tv/day": shows,
        "/3/discover/tv": shows,
        "/3/tv/1": { status: "Ended" },
      });

      const res = await get(path, { SHOW_STATUS_BACKFILL_MAX: "1" });

      const { results } = await res.json();
      expect(results.map((r) => [r.id, r.status])).toEqual([
        [1, "Ended"],
        [2, null],
      ]);
      expect(tmdb.asked).toHaveLength(2);
    },
  );

  it("serves a plain movie list with its page numbers", async () => {
    const tmdb = fakeTmdb({
      "/3/movie/upcoming": { page: 2, total_pages: 9, results: [{ id: 1 }] },
    });

    const res = await get("/list/movies-upcoming?page=2&region=PL");

    expect(await res.json()).toMatchObject({ page: 2, total_pages: 9 });
    expect(tmdb.query(0)).toMatchObject({ page: "2", region: "PL" });
  });

  it("serves a discover-backed list", async () => {
    const tmdb = fakeTmdb({ "/3/discover/movie": { results: [{ id: 1 }] } });

    await get("/list/movies-top-rated");

    expect(tmdb.query(0)).toMatchObject({ sort_by: "vote_average.desc" });
  });

  it("passes the filters on to discover", async () => {
    const tmdb = fakeTmdb({ "/3/discover/movie": { results: [] } });

    await get(
      "/discover/movie?with_watch_providers=8&watch_region=PL&with_genres=18&adult_only=1&keyword=155477&include_adult=true",
    );

    expect(tmdb.query(0)).toMatchObject({
      with_watch_providers: "8",
      watch_region: "PL",
      with_genres: "18",
      with_keywords: "155477",
    });
  });
});

// Contract for upcoming movies in a region. TMDB also lists films whose first cinema date
// there has passed (re-releases, and limited releases going wide), under that old date.
// Each is dated by the rule of the title page: the first wide cinema release in the region.
// It stays, under that date, only if the date is still to come.
describe("upcoming movies in a region", () => {
  // The route reads the real clock: dates far on either side of it.
  const PAST = "1977-05-25";
  const SOON = "2999-01-01";
  const LATER = "2999-02-01";
  const LIMITED = 2;
  const WIDE = 3;

  const release = (type, date) => ({
    type,
    release_date: `${date}T00:00:00.000Z`,
  });
  const releasedIn = (region, ...releases) => ({
    results: [{ iso_3166_1: region, release_dates: releases }],
  });
  const upcoming = (...rows) => ({ "/3/discover/movie": { results: rows } });

  const ask = async (query = "?upcoming=1&region=FR") => {
    const res = await get(`/discover/movie${query}`);
    const { results } = await res.json();
    return results.map((card) => [card.id, card.date]);
  };

  it("leaves out a film that is only coming back", async () => {
    fakeTmdb({
      ...upcoming({ id: 1, release_date: PAST }, { id: 2, release_date: SOON }),
      "/3/movie/1/release_dates": releasedIn(
        "FR",
        release(WIDE, PAST),
        release(WIDE, SOON),
      ),
    });

    expect(await ask()).toEqual([[2, SOON]]);
  });

  it("keeps a limited release that goes wide later, under that date", async () => {
    fakeTmdb({
      ...upcoming({ id: 1, release_date: PAST }),
      "/3/movie/1/release_dates": releasedIn(
        "FR",
        release(LIMITED, PAST),
        release(WIDE, LATER),
      ),
    });

    expect(await ask()).toEqual([[1, LATER]]);
  });

  it("leaves out an old film whose dates cannot be read", async () => {
    fakeTmdb(upcoming({ id: 1, release_date: PAST }));

    expect(await ask()).toEqual([]);
  });

  it("asks for dates only where the listed one has passed", async () => {
    const tmdb = fakeTmdb(upcoming({ id: 1, release_date: SOON }));

    expect(await ask()).toEqual([[1, SOON]]);
    expect(tmdb.asked).toHaveLength(1);
  });

  it.each([
    { when: "without a region", query: "?upcoming=1" },
    { when: "outside Coming soon", query: "?region=FR" },
  ])("keeps old films $when", async ({ query }) => {
    fakeTmdb(upcoming({ id: 1, release_date: PAST }));

    expect(await ask(query)).toEqual([[1, PAST]]);
  });
});
