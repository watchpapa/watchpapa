import { Hono } from "hono";
import { config } from "../env.js";
import { tmdbFetchAllSettled } from "../tmdb/client.js";
import { publicCache } from "../cacheHeaders.js";
import { sitemapIndex, urlEntry, urlset } from "../sitemap/xml.js";
import { STATIC_LASTMOD, STATIC_URLS } from "../sitemap/staticPages.js";
import { OK } from "../httpStatus.js";

// /sitemap*.xml

export const sitemap = new Hono();

const BASE_URL = "https://watchpapa.tv";
const SECONDS_PER_DAY = 86_400;
const BROWSER_SECONDS = 3600;

const xml = (c, body) =>
  c.body(body, OK, {
    "Content-Type": "application/xml; charset=utf-8",
    ...publicCache(SECONDS_PER_DAY, BROWSER_SECONDS),
  });

sitemap.get("/sitemap.xml", (c) =>
  xml(
    c,
    sitemapIndex([
      { loc: `${BASE_URL}/sitemap-static.xml`, lastmod: STATIC_LASTMOD },
      { loc: `${BASE_URL}/sitemap-movies.xml` },
      { loc: `${BASE_URL}/sitemap-shows.xml` },
      { loc: `${BASE_URL}/sitemap-people.xml` },
    ]),
  ),
);

sitemap.get("/sitemap-static.xml", (c) => {
  const entries = STATIC_URLS.map(({ path, changefreq, priority }) =>
    urlEntry({
      loc: `${BASE_URL}${path}`,
      changefreq,
      priority,
      lastmod: STATIC_LASTMOD,
    }),
  );
  return xml(c, urlset(entries));
});

// The ids of the first `pages` pages of some TMDB lists, each once.
async function listIds(env, paths, pages) {
  const requests = paths.flatMap((path) =>
    Array.from({ length: pages }, (_, i) => ({
      path,
      params: { page: i + 1 },
      opts: { ttl: SECONDS_PER_DAY },
    })),
  );
  const lists = await tmdbFetchAllSettled(env, requests);
  const ids = lists
    .flatMap((list) => list?.results ?? [])
    .map((title) => title.id)
    .filter(Boolean);
  return [...new Set(ids)];
}

const titleSitemap =
  ({ lists, section, changefreq, priority }) =>
  async (c) => {
    const ids = await listIds(c.env, lists, config(c.env).sitemapPages);
    const entries = ids.map((id) =>
      urlEntry({
        loc: `${BASE_URL}/${section}/${id}`,
        changefreq,
        priority,
      }),
    );
    return xml(c, urlset(entries));
  };

sitemap.get(
  "/sitemap-movies.xml",
  titleSitemap({
    lists: ["/movie/popular", "/movie/top_rated"],
    section: "movies",
    changefreq: "weekly",
    priority: "0.6",
  }),
);

sitemap.get(
  "/sitemap-shows.xml",
  titleSitemap({
    lists: ["/tv/popular", "/tv/top_rated"],
    section: "shows",
    changefreq: "weekly",
    priority: "0.7",
  }),
);

sitemap.get(
  "/sitemap-people.xml",
  titleSitemap({
    lists: ["/person/popular"],
    section: "people",
    changefreq: "monthly",
    priority: "0.5",
  }),
);
