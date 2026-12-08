import { Hono } from "hono";
import { TmdbNotFound } from "../tmdb/client.js";
import { readLocale } from "../tmdb/locale.js";
import { buildMeta, notFound } from "../lib/meta.js";
import { loadContentPage } from "../pageMeta/loadPage.js";
import { STATIC_PAGES } from "../pageMeta/staticPages.js";
import { OK } from "../httpStatus.js";

// GET /api/meta?path=<pathname>, for Frontend/functions/_middleware.js, which
// puts the title, Open Graph tags and JSON-LD into the page. Always HTTP 200, so
// it caches; `httpStatus` in the body says what the page should answer.

export const meta = new Hono();

const CACHE = { "Cache-Control": "public, s-maxage=86400, max-age=300" };

async function describePage(c, path) {
  if (path === "/") {
    return buildMeta("home", {});
  }
  const copy = Object.hasOwn(STATIC_PAGES, path) ? STATIC_PAGES[path] : null;
  if (copy) {
    return buildMeta("static", {
      path,
      staticTitle: copy.title,
      staticDescription: copy.description,
    });
  }
  const context = { env: c.env, locale: readLocale(c) };
  const content = await loadContentPage(context, path);
  return content ? buildMeta(content.kind, content.payload) : notFound();
}

meta.get("/", async (c) => {
  try {
    const page = await describePage(c, c.req.query("path") || "/");
    return c.json(page, OK, CACHE);
  } catch (error) {
    if (error instanceof TmdbNotFound) {
      return c.json(notFound(), OK, CACHE);
    }
    throw error;
  }
});
