import { Hono } from "hono";
import { tmdbFetchAllSettled } from "../tmdb/client.js";
import { TTL } from "../tmdb/lists.js";
import { publicCache } from "../cacheHeaders.js";
import { BAD_GATEWAY, BAD_REQUEST, NOT_FOUND, OK } from "../httpStatus.js";

const SECONDS_PER_DAY = 86_400;
const BROWSER_SECONDS = 300;
const MAX_POSTERS = 80;

// GET /api/posters: the background wall of the sign-in page.
export const posters = new Hono();

const POSTER_PAGES = ["/movie/popular", "/tv/popular"].flatMap((path) =>
  [1, 2].map((page) => ({
    path,
    params: { page },
    opts: { ttl: TTL.sitemap },
  })),
);

const posterPaths = (list) =>
  (list?.results ?? [])
    .filter((title) => !title.adult && title.poster_path)
    .map((title) => title.poster_path);

posters.get("/", async (c) => {
  const lists = await tmdbFetchAllSettled(c.env, POSTER_PAGES);
  const paths = lists.flatMap(posterPaths).slice(0, MAX_POSTERS);
  const headers = publicCache(SECONDS_PER_DAY, BROWSER_SECONDS);
  return c.json({ paths }, OK, headers);
});

// GET /api/image-proxy?path=&size=: a TMDB image with CORS headers, so the
// share cards can draw it on a canvas.
export const imageProxy = new Hono();

const VALID_SIZES = new Set([
  "w92",
  "w154",
  "w185",
  "w342",
  "w500",
  "w780",
  "original",
]);
const SAFE_PATH = /^\/[a-zA-Z0-9/_.-]+\.(jpg|jpeg|png|webp)$/;

imageProxy.get("/", async (c) => {
  const path = c.req.query("path") ?? "";
  const size = c.req.query("size") ?? "w342";
  if (!SAFE_PATH.test(path) || !VALID_SIZES.has(size)) {
    return c.body(null, BAD_REQUEST);
  }

  const upstream = await fetch(`https://image.tmdb.org/t/p/${size}${path}`, {
    cf: { cacheEverything: true, cacheTtl: SECONDS_PER_DAY },
  });
  if (!upstream.ok) {
    const status = upstream.status === NOT_FOUND ? NOT_FOUND : BAD_GATEWAY;
    return c.body(null, status);
  }

  return new Response(upstream.body, {
    status: OK,
    headers: {
      "Content-Type": upstream.headers.get("Content-Type") || "image/jpeg",
      "Cache-Control": `public, max-age=${SECONDS_PER_DAY}, immutable`,
      "Access-Control-Allow-Origin": "*",
    },
  });
});
