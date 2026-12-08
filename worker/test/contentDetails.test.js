import { describe, it, expect, vi, afterEach } from "vitest";
import { content } from "../src/routes/content.js";
import { send } from "./helpers/request.js";
import { fakeTmdb, TMDB_ENV } from "./helpers/fakeTmdb.js";

const get = (path) => send(content, path, { env: TMDB_ENV });
const cacheOf = (ttl) => `public, s-maxage=${ttl}, max-age=60`;

afterEach(() => vi.unstubAllGlobals());

// Contract for the detail routes:
// - ids that are not positive numbers are 400 and ask TMDB nothing
// - the answer is the normalized title, cached for the kind's lifetime
describe("detail routes", () => {
  it.each([
    "/movie/0",
    "/show/x",
    "/show/1/season/-1",
    "/show/1/season/1/episode/0",
    "/person/0",
    "/collection/0",
  ])("rejects %s", async (path) => {
    const tmdb = fakeTmdb();

    const res = await get(path);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Bad id" });
    expect(tmdb.asked).toEqual([]);
  });

  const answered = ([path, tmdbPath, type, ttl = 86400]) => ({
    path,
    tmdbPath,
    type,
    ttl,
  });

  it.each([
    answered(["/movie/5", "/3/movie/5", "movie"]),
    answered(["/show/5", "/3/tv/5", "show"]),
    answered(["/show/5/season/0", "/3/tv/5/season/0", "season", 43200]),
    answered([
      "/show/5/season/1/episode/2",
      "/3/tv/5/season/1/episode/2",
      "episode",
      43200,
    ]),
    answered(["/person/3", "/3/person/3", "person"]),
  ])("answers $path", async ({ path, tmdbPath, type, ttl }) => {
    fakeTmdb({ [tmdbPath]: { id: 5, overview: "About" } });

    const res = await get(path);

    expect(await res.json()).toMatchObject({ type, id: 5 });
    expect(res.headers.get("cache-control")).toBe(cacheOf(ttl));
  });
});

// Contract for a missing translation: when a movie or show has no overview in a
// language other than English, the English one is used and marked; a failure to
// get it changes nothing.
describe.each([
  ["/movie/5", "/3/movie/5"],
  ["/show/5", "/3/tv/5"],
])("%s without a translated overview", (path, tmdbPath) => {
  const translated = (english) => (url) =>
    url.searchParams.get("language") === "en-US"
      ? english
      : { id: 5, overview: "" };

  it("takes the English text", async () => {
    fakeTmdb({ [tmdbPath]: translated({ overview: "About", tagline: "T" }) });

    const res = await get(`${path}?lang=pl-PL`);

    expect(await res.json()).toMatchObject({
      overview: "About",
      tagline: "T",
      overview_fallback: "en-US",
    });
  });

  it.each([{}, 401])("stays empty when English gives %j", async (english) => {
    fakeTmdb({ [tmdbPath]: translated(english) });

    const res = await get(`${path}?lang=pl-PL`);

    const body = await res.json();
    expect(body.overview).toBe("");
    expect(body).not.toHaveProperty("overview_fallback");
  });

  it("asks once when the language is English", async () => {
    const tmdb = fakeTmdb({ [tmdbPath]: { id: 5 } });

    await get(path);

    expect(tmdb.asked).toHaveLength(1);
  });
});

describe("GET /collection/:id without a translated overview", () => {
  const translation = (language, country, data) => ({
    iso_639_1: language,
    iso_3166_1: country,
    data,
  });
  const english = translation("en", "US", { overview: "English" });
  const polish = translation("pl", "PL", {
    overview: "Polski",
    title: "Seria",
  });

  it.each([
    [[english, polish], "Polski", "Seria"],
    [[english], "English", ""],
    [[], "", ""],
  ])("picks the best of %#", async (translations, overview, name) => {
    fakeTmdb({
      "/3/collection/4": { id: 4 },
      "/3/collection/4/translations": { translations },
    });

    const res = await get("/collection/4?lang=pl-PL");

    expect(await res.json()).toMatchObject({ overview, name });
  });

  it("answers without it when translations fail", async () => {
    fakeTmdb({ "/3/collection/4": { id: 4 } });

    const res = await get("/collection/4");

    expect(res.status).toBe(200);
  });
});

// Contract for GET /search/collections: 2..100 characters; shorter gives an
// empty page without asking TMDB.
describe("GET /search/collections", () => {
  it("answers an empty page for one letter", async () => {
    const tmdb = fakeTmdb();

    const res = await get("/search/collections?q=%20a%20");

    expect(await res.json()).toEqual({ results: [], page: 1, total_pages: 1 });
    expect(tmdb.asked).toEqual([]);
  });

  it("rejects a very long search", async () => {
    const res = await get(`/search/collections?q=${"x".repeat(101)}`);

    expect(res.status).toBe(400);
  });

  it("lists the collections found", async () => {
    const tmdb = fakeTmdb({
      "/3/search/collection": { results: [{ id: 4, name: "Alien" }] },
    });

    const res = await get("/search/collections?q=alien&page=2");

    expect(await res.json()).toEqual({
      results: [
        {
          type: "collection",
          id: 4,
          name: "Alien",
          poster_path: null,
          backdrop_path: null,
        },
      ],
      page: 2,
      total_pages: 1,
    });
    expect(tmdb.query(0)).toMatchObject({ query: "alien", page: "2" });
  });
});
