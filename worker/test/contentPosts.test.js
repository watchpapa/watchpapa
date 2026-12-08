import { describe, it, expect, vi, afterEach } from "vitest";
import { content } from "../src/routes/content.js";
import { send } from "./helpers/request.js";
import { fakeTmdb, TMDB_ENV } from "./helpers/fakeTmdb.js";

const post = (path, body, env = {}) =>
  send(content, path, {
    method: "POST",
    body,
    env: { ...TMDB_ENV, ...env },
  });

afterEach(() => vi.unstubAllGlobals());

const SHOW = { id: 5, name: "Dune", seasons: [] };
const SEASON = {
  id: 50,
  season_number: 1,
  episodes: [{ id: 501, episode_number: 2, season_number: 1 }],
};

// Contract for POST /batch:
// - one card per item under its key; what cannot be had is listed as missing
// - a show or season needed twice is fetched once
// - at most BATCH_MAX items and BATCH_SUBREQ_BUDGET fetches
describe("POST /batch", () => {
  const season = { type: "season", showId: 5, seasonNumber: 1 };
  const episode = { ...season, type: "episode", episodeNumber: 2 };

  it.each(["{", "[]", {}, { items: "x" }])("copes with %j", async (body) => {
    fakeTmdb();

    const res = await post("/batch", body);

    expect(res.status).toBe(body === "{" ? 400 : 200);
  });

  it("answers cards for every kind", async () => {
    fakeTmdb({
      "/3/movie/1": { id: 1 },
      "/3/tv/5": SHOW,
      "/3/person/3": { id: 3 },
      "/3/tv/5/season/1": SEASON,
    });
    const items = [
      { type: "movie", id: 1 },
      { type: "show", id: 5 },
      { type: "person", id: 3 },
      season,
      episode,
    ];

    const res = await post("/batch", { items });

    const { cards, missing } = await res.json();
    expect(Object.keys(cards).sort()).toEqual([
      "episode:5:1:2",
      "movie:1",
      "person:3",
      "season:5:1",
      "show:5",
    ]);
    expect(cards["episode:5:1:2"]).toMatchObject({
      showId: 5,
      showTitle: "Dune",
    });
    expect(missing).toEqual([]);
  });

  it("fetches a shared show once", async () => {
    const tmdb = fakeTmdb({ "/3/tv/5": SHOW, "/3/tv/5/season/1": SEASON });

    await post("/batch", { items: [{ type: "show", id: 5 }, season, episode] });

    expect(tmdb.paths().sort()).toEqual(["/3/tv/5", "/3/tv/5/season/1"]);
  });

  it.each([
    ["an unknown title", { type: "movie", id: 9 }, "movie:9"],
    ["an unknown episode", { ...episode, episodeNumber: 7 }, "episode:5:1:7"],
    ["a failing fetch", { type: "person", id: 4 }, "person:4"],
  ])("lists %s as missing", async (_, item, key) => {
    fakeTmdb({
      "/3/tv/5": SHOW,
      "/3/tv/5/season/1": SEASON,
      "/3/person/4": 401,
    });

    const res = await post("/batch", { items: [item] });

    expect((await res.json()).missing).toEqual([key]);
  });

  it("stops at the fetch budget", async () => {
    const tmdb = fakeTmdb({ "/3/movie/1": { id: 1 } });
    const items = [
      { type: "movie", id: 1 },
      { type: "movie", id: 2 },
    ];

    const res = await post("/batch", { items }, { BATCH_SUBREQ_BUDGET: "1" });

    expect((await res.json()).missing).toEqual(["movie:2"]);
    expect(tmdb.asked).toHaveLength(1);
  });
});

// Contract for POST /releases:
// - the episodes of the given shows that air in that month, grouped by day
// - at most the two newest started seasons per show
// - a show that ended before the month is not looked into
describe("POST /releases", () => {
  const month = { year: 2026, month: 2 };
  const season = (number, airDate) => ({
    season_number: number,
    air_date: airDate,
  });
  const episode = (number, airDate) => ({
    episode_number: number,
    air_date: airDate,
  });

  it.each([{ month: 1 }, { year: 2026, month: 13 }])(
    "rejects %j",
    async (body) => {
      const res = await post("/releases", body);

      expect(res.status).toBe(400);
    },
  );

  it("groups the month's episodes by day", async () => {
    const tmdb = fakeTmdb({
      "/3/tv/5": {
        name: "Dune",
        seasons: [
          season(0, "2020-01-01"),
          season(1, "2024-01-01"),
          season(2, "2025-01-01"),
          season(3, "2026-02-01"),
          season(4, "2027-01-01"),
        ],
      },
      "/3/tv/5/season/3": {
        season_number: 3,
        episodes: [
          episode(1, "2026-02-28"),
          episode(2, "2026-03-01"),
          episode(3, null),
        ],
      },
    });

    const res = await post("/releases", { showIds: [5, 5, "6"], ...month });

    expect(await res.json()).toEqual({
      entries: {
        "2026-02-28": [
          {
            type: "episode",
            showId: 5,
            showName: "Dune",
            seasonNumber: 3,
            episodeNumber: 1,
            name: "",
            runtime: null,
          },
        ],
      },
    });
    expect(tmdb.paths().sort()).toEqual([
      "/3/tv/5",
      "/3/tv/5/season/2",
      "/3/tv/5/season/3",
    ]);
  });

  it("skips a show that is over", async () => {
    const tmdb = fakeTmdb({
      "/3/tv/5": { last_air_date: "2026-01-31", seasons: [season(1, null)] },
    });

    await post("/releases", { showIds: [5], ...month });

    expect(tmdb.asked).toHaveLength(1);
  });

  it("ignores a show TMDB no longer has", async () => {
    fakeTmdb();

    const res = await post("/releases", { showIds: [5], ...month });

    expect(await res.json()).toEqual({ entries: {} });
  });
});

// Contract for POST /recommendations:
// - candidates come from the seeds' recommendations; seeds and excluded titles
//   are never returned; one recommended by more seeds ranks higher
// - with providers and a region, a second list holds those watchable there
// - the answer is private to the caller
describe("POST /recommendations", () => {
  const seeds = [
    { type: "movie", id: 1, weight: 10 },
    { type: "movie", id: 2, weight: 10 },
  ];
  const library = {
    "/3/movie/1/recommendations": { results: [{ id: 10 }, { id: 11 }] },
    "/3/movie/2/recommendations": { results: [{ id: 11 }, { id: 1 }] },
  };
  const ids = (cards) => cards.map((card) => card.id);

  it("ranks what the seeds agree on first", async () => {
    fakeTmdb(library);

    const res = await post("/recommendations", { items: seeds });

    expect(ids((await res.json()).results)).toEqual([11, 10]);
    expect(res.headers.get("cache-control")).toBe("private, max-age=60");
  });

  it("leaves out what the user has", async () => {
    fakeTmdb(library);

    const res = await post("/recommendations", {
      items: seeds,
      exclude: [{ type: "movie", id: 11 }],
    });

    expect(ids((await res.json()).results)).toEqual([10]);
  });

  it("adds what is on the user's services", async () => {
    fakeTmdb({
      ...library,
      "/3/movie/10": {
        id: 10,
        "watch/providers": {
          results: { PL: { flatrate: [{ provider_id: 8 }] } },
        },
      },
      "/3/movie/11": { id: 11 },
    });

    const res = await post("/recommendations", {
      items: seeds,
      providers: [8],
      watchRegion: "PL",
    });

    expect(ids((await res.json()).resultsOnMyServices)).toEqual([10]);
  });

  it("rejects a body that is not JSON", async () => {
    const res = await post("/recommendations", "{");

    expect(res.status).toBe(400);
  });
});
