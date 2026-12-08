import { describe, it, expect, vi, afterEach } from "vitest";
import { imageProxy, posters } from "../src/routes/images.js";
import { search } from "../src/routes/search.js";
import { sitemap } from "../src/routes/sitemap.js";
import { send } from "./helpers/request.js";
import { fakeTmdb, TMDB_ENV } from "./helpers/fakeTmdb.js";

const get = (app, path, env = {}) =>
  send(app, path, { env: { ...TMDB_ENV, ...env } });

afterEach(() => vi.unstubAllGlobals());

// Contract for GET /api/search:
// - 2..100 characters; shorter gives an empty page without asking TMDB
// - movies, shows and people in TMDB's order, shows with their status
describe("search", () => {
  it("answers an empty page for one letter", async () => {
    const tmdb = fakeTmdb();

    const res = await get(search, "/?q=a");

    expect(await res.json()).toEqual({ results: [], page: 1, total_pages: 1 });
    expect(tmdb.asked).toEqual([]);
  });

  it("rejects a very long search", async () => {
    const res = await get(search, `/?q=${"x".repeat(101)}`);

    expect(res.status).toBe(400);
  });

  it("finds titles and fills in a show's status", async () => {
    fakeTmdb({
      "/3/search/multi": {
        results: [
          { id: 5, media_type: "tv" },
          { id: 1, media_type: "movie" },
        ],
      },
      "/3/tv/5": { status: "Ended" },
    });

    const res = await get(search, "/?q=dune");

    const { results } = await res.json();
    expect(results.map((r) => [r.type, r.tmdbId, r.status])).toEqual([
      ["show", 5, "Ended"],
      ["movie", 1, undefined],
    ]);
    expect(res.headers.get("cache-control")).toBe(
      "public, s-maxage=600, max-age=30",
    );
  });
});

// Contract for GET /api/posters: up to 80 posters of popular titles, no adult
// ones, for the sign-in background.
describe("posters", () => {
  it("collects the poster paths", async () => {
    fakeTmdb({
      "/3/movie/popular": (url) => ({
        results: [
          { poster_path: `/m${url.searchParams.get("page")}.jpg` },
          { poster_path: "/adult.jpg", adult: true },
          {},
        ],
      }),
    });

    const res = await get(posters, "/");

    expect(await res.json()).toEqual({ paths: ["/m1.jpg", "/m2.jpg"] });
  });
});

// Contract for GET /api/image-proxy:
// - only an image path and a known size are fetched from TMDB's image host
// - the image is passed on with a permissive CORS header
describe("image proxy", () => {
  it.each([
    "",
    "?path=%2Fa.svg",
    "?path=https%3A%2F%2Fx.test%2Fa.jpg",
    "?path=%2Fa.jpg&size=w1",
  ])("rejects %j", async (query) => {
    const tmdb = fakeTmdb();

    const res = await get(imageProxy, `/${query}`);

    expect(res.status).toBe(400);
    expect(tmdb.asked).toEqual([]);
  });

  it("passes the image on", async () => {
    const tmdb = fakeTmdb({ "/t/p/w342/a.jpg": {} });

    const res = await get(imageProxy, "/?path=%2Fa.jpg");

    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(tmdb.asked[0].host).toBe("image.tmdb.org");
  });

  it.each([
    [404, 404],
    [500, 502],
  ])("answers %i from TMDB with %i", async (upstream, status) => {
    fakeTmdb({ "/t/p/w342/a.jpg": upstream });

    const res = await get(imageProxy, "/?path=%2Fa.jpg");

    expect(res.status).toBe(status);
  });
});

// Contract for the sitemaps: an index, the static pages, and one per kind built
// from TMDB's popular and top-rated lists, each id once.
describe("sitemaps", () => {
  const xml = async (path, env) => {
    const res = await get(sitemap, path, env);
    expect(res.headers.get("content-type")).toBe(
      "application/xml; charset=utf-8",
    );
    return res.text();
  };

  it("indexes the four sitemaps", async () => {
    const body = await xml("/sitemap.xml");

    expect(body.match(/<sitemap>/g)).toHaveLength(4);
  });

  it("lists the static pages with their date", async () => {
    const body = await xml("/sitemap-static.xml");

    expect(body).toContain("<loc>https://watchpapa.tv/about</loc>");
    expect(body).toContain("<lastmod>");
  });

  it.each(["/top/movies", "/top/shows"])("lists %s", async (path) => {
    const body = await xml("/sitemap-static.xml");

    expect(body).toContain(`<loc>https://watchpapa.tv${path}</loc>`);
  });

  it.each([
    ["/sitemap-movies.xml", "movie", "movies"],
    ["/sitemap-shows.xml", "tv", "shows"],
    ["/sitemap-people.xml", "person", "people"],
  ])("builds %s", async (path, kind, section) => {
    const list = { results: [{ id: 7 }, {}] };
    const tmdb = fakeTmdb({
      [`/3/${kind}/popular`]: list,
      [`/3/${kind}/top_rated`]: list,
    });

    const body = await xml(path, { SITEMAP_PAGES: "2" });

    expect(body.match(/<loc>/g)).toHaveLength(1);
    expect(body).toContain(`<loc>https://watchpapa.tv/${section}/7</loc>`);
    expect(body).not.toContain("<lastmod>");
    expect(tmdb.asked).toHaveLength(kind === "person" ? 2 : 4);
  });
});
