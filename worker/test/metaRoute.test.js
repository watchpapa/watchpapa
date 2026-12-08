import { describe, it, expect, vi, afterEach } from "vitest";
import { meta } from "../src/routes/meta.js";
import { send } from "./helpers/request.js";
import { fakeTmdb, TMDB_ENV } from "./helpers/fakeTmdb.js";

const library = {
  "/3/movie/5": { id: 5, title: "Heat" },
  "/3/tv/5": { id: 5, name: "Dune" },
  "/3/tv/5/season/0": { season_number: 0, name: "Specials" },
  "/3/tv/5/season/1": { season_number: 1, name: "Season 1" },
  "/3/tv/5/season/1/episode/2": { name: "Pilot", episode_number: 2 },
  "/3/person/3": { id: 3, name: "Ada" },
  "/3/collection/4": { id: 4, name: "Alien Collection" },
};

const metaFor = async (path) => {
  const res = await send(meta, `/?path=${encodeURIComponent(path)}`, {
    env: TMDB_ENV,
  });
  return { res, body: await res.json() };
};

afterEach(() => vi.unstubAllGlobals());

// Contract for GET /api/meta?path=:
// - always HTTP 200 and cached; `httpStatus` says what the page should answer
// - titles come from TMDB for content pages and from a table for the rest
// - a path that is no page, or a title TMDB does not have, is a 404 page
describe("GET /api/meta", () => {
  it.each([
    ["/", "Discover Films, Shows & People — watchpapa", 0],
    ["/about", "About watchpapa — watchpapa", 0],
    ["/top/movies", "Top 100 movies — watchpapa", 0],
    ["/top/shows", "Top 100 shows — watchpapa", 0],
    ["/movies/5", "Heat — watchpapa", 1],
    ["/shows/5", "Dune — watchpapa", 1],
    ["/shows/5/seasons/0", "Specials — Dune — watchpapa", 2],
    ["/shows/5/seasons/1/episodes/2", "Pilot — Dune Season 1 — watchpapa", 3],
    ["/people/3", "Ada — watchpapa", 1],
    ["/collections/4", "Alien Collection — watchpapa", 1],
  ])("describes %s", async (path, title, fetches) => {
    const tmdb = fakeTmdb(library);

    const { res, body } = await metaFor(path);

    expect(body).toMatchObject({ httpStatus: 200, title });
    expect(tmdb.asked).toHaveLength(fetches);
    expect(res.headers.get("cache-control")).toBe(
      "public, s-maxage=86400, max-age=300",
    );
  });

  it.each([
    "/nowhere",
    "/movies/0",
    "/movies/9",
    "/shows/0/seasons/1",
    "/shows/5/seasons/1/episodes/0",
    "/people/0",
    "/collections/0",
    "constructor",
    "toString",
  ])("answers a 404 page for %s", async (path) => {
    fakeTmdb(library);

    const { res, body } = await metaFor(path);

    expect(res.status).toBe(200);
    expect(body).toMatchObject({ httpStatus: 404, noindex: true });
  });

  it("does not hide other TMDB failures", async () => {
    fakeTmdb({ "/3/movie/5": 401 });

    const res = await send(meta, "/?path=%2Fmovies%2F5", { env: TMDB_ENV });

    expect(res.status).toBe(500);
  });
});
