import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { content } from "../src/routes/content.js";
import { send } from "./helpers/request.js";

const ENV = { TMDB_API_KEY_SECRET: "key" };

let asked;

beforeEach(() => {
  asked = [];
  vi.stubGlobal("fetch", async (url) => {
    asked.push(new URL(url).pathname);
    return Response.json({ id: 1, results: [] });
  });
});

afterEach(() => vi.unstubAllGlobals());

const post = (path, body) =>
  send(content, path, { method: "POST", body, env: ENV });

const SNEAKY = [
  "1/../../account",
  "../configuration",
  "1?x=1",
  "5abc",
  -3,
  1.5,
  null,
];

// Contract for ids in a request body: only a positive whole number (a season may
// be 0), as a number or as digits, ever becomes part of a TMDB address. A batch
// item with anything else is reported missing.
describe("ids in POST /batch", () => {
  it.each(SNEAKY)("asks TMDB nothing for the id %j", async (id) => {
    const items = [
      { type: "movie", id },
      { type: "show", id },
      { type: "person", id },
      { type: "season", showId: id, seasonNumber: 1 },
      { type: "season", showId: 1, seasonNumber: id },
      { type: "episode", showId: id, seasonNumber: 1, episodeNumber: 1 },
    ];

    const res = await post("/batch", { items });

    expect(res.status).toBe(200);
    expect((await res.json()).missing).toHaveLength(items.length);
    expect(asked).toEqual([]);
  });

  it.each([
    [{ type: "movie", id: 12 }, "/3/movie/12"],
    [{ type: "movie", id: "12" }, "/3/movie/12"],
    [{ type: "season", showId: 5, seasonNumber: 0 }, "/3/tv/5/season/0"],
  ])("still fetches %j", async (item, path) => {
    await post("/batch", { items: [item] });

    expect(asked).toContain(path);
  });

  it("skips an item that is not an object", async () => {
    const res = await post("/batch", {
      items: [null, { type: "movie", id: 2 }],
    });

    expect(res.status).toBe(200);
    expect(asked).toEqual(["/3/movie/2"]);
  });
});

describe("ids in POST /recommendations", () => {
  it.each(SNEAKY)("ignores a seed with the id %j", async (id) => {
    const res = await post("/recommendations", {
      items: [{ type: "movie", id }],
    });

    expect(await res.json()).toEqual({ results: [] });
    expect(asked).toEqual([]);
  });

  it("still uses a numeric seed", async () => {
    await post("/recommendations", { items: [{ type: "show", id: 7 }] });

    expect(asked).toContain("/3/tv/7/recommendations");
  });
});
