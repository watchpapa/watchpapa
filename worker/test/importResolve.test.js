import { describe, it, expect, vi, afterEach } from "vitest";
import { resolveChunk } from "../src/import/resolve.js";
import { filmKey } from "../src/import/filmKey.js";

const ENV = { TMDB_API_KEY_SECRET: "KEY" };

afterEach(() => vi.unstubAllGlobals());

// `routes` maps a part of a URL to the answer for it.
function stubNetwork(routes) {
  const requested = [];
  vi.stubGlobal("fetch", async (url) => {
    requested.push(url);
    const [, answer] =
      Object.entries(routes).find(([part]) => url.includes(part)) ?? [];
    if (!answer) {
      throw new Error(`unexpected ${url}`);
    }
    return answer();
  });
  return requested;
}

const json = (body) => () => Response.json(body);
const notFound = () => new Response("", { status: 404 });

const search = (...results) => ({ "/search/movie": json({ results }) });

// Contract for resolveChunk(env, items):
// - one answer per { name, year, uri? } item, in order: { tmdbId } or null
// - a uri that leads to a TMDB movie wins over the search
// - the search prefers a result released in `year`, else takes the first
// - a failing lookup is null, never an error
describe("resolveChunk", () => {
  it("takes the id from a TMDB link without searching", async () => {
    const requested = stubNetwork({ "/3/movie/550": json({ id: 550 }) });

    const out = await resolveChunk(ENV, [
      {
        name: "Fight Club",
        year: "1999",
        uri: " https://www.themoviedb.org/movie/550 ",
      },
    ]);

    expect(out).toEqual([{ tmdbId: 550 }]);
    expect(requested).toHaveLength(1);
  });

  it.each([
    [
      "the address it redirects to",
      () => ({
        ok: true,
        url: "https://themoviedb.org/movie/7",
        text: async () => "",
      }),
    ],
    [
      "a link in the page",
      () => new Response('<a href="https://www.themoviedb.org/movie/7">'),
    ],
  ])("follows a Letterboxd link to %s", async (_, page) => {
    stubNetwork({ "boxd.it": page, "/3/movie/7": json({ id: 7 }) });

    const out = await resolveChunk(ENV, [
      { name: "X", year: "2000", uri: "https://boxd.it/abc" },
    ]);

    expect(out).toEqual([{ tmdbId: 7 }]);
  });

  it.each([
    ["has no TMDB link", { "boxd.it": () => new Response("<html>") }],
    ["fails", { "boxd.it": notFound }],
    ["cannot be reached", {}],
    [
      "points to a deleted movie",
      {
        "boxd.it": () => new Response("themoviedb.org/movie/7"),
        "/3/movie/7": notFound,
      },
    ],
  ])("searches when the link %s", async (_, routes) => {
    stubNetwork({ ...routes, ...search({ id: 3 }) });

    const out = await resolveChunk(ENV, [
      { name: "X", year: "2000", uri: "https://boxd.it/abc" },
    ]);

    expect(out).toEqual([{ tmdbId: 3 }]);
  });

  it("does not fetch a link to another site", async () => {
    const requested = stubNetwork(search({ id: 3 }));

    await resolveChunk(ENV, [
      { name: "X", year: "2000", uri: "https://example.com/x" },
    ]);

    expect(requested).toHaveLength(1);
    expect(requested[0]).toContain("/search/movie");
  });

  it("prefers a result from the asked year", async () => {
    stubNetwork(
      search(
        { id: 1, release_date: "1980-01-01" },
        { id: 2, release_date: "2000-05-05" },
      ),
    );

    const out = await resolveChunk(ENV, [{ name: " X ", year: "2000" }]);

    expect(out).toEqual([{ tmdbId: 2 }]);
  });

  it.each([
    ["nothing is found", search()],
    ["the search fails", { "/search/movie": notFound }],
  ])("answers null when %s", async (_, routes) => {
    stubNetwork(routes);

    const out = await resolveChunk(ENV, [{ name: "X", year: "2000" }]);

    expect(out).toEqual([null]);
  });

  it("passes on a TMDB failure for a linked movie", async () => {
    stubNetwork({
      "/3/movie/550": () => new Response("", { status: 401 }),
    });

    await expect(
      resolveChunk(ENV, [
        { name: "X", year: "2000", uri: "themoviedb.org/movie/550" },
      ]),
    ).rejects.toMatchObject({ status: 401 });
  });
});

// Contract for filmKey(item): the link if there is one, else name and year,
// without regard to case. The frontend builds the same key.
describe("filmKey", () => {
  it.each([
    [
      { uri: " https://boxd.it/AbC ", name: "X", year: 2000 },
      "https://boxd.it/abc",
    ],
    [{ uri: "  ", name: "Fight Club", year: 1999 }, "fight club|||1999"],
    [{ name: "X", year: 2000 }, "x|||2000"],
  ])("keys %j", (item, key) => {
    expect(filmKey(item)).toBe(key);
  });
});
