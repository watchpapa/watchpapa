import { Hono } from "hono";
import { tmdbFetch, tmdbFetchAllSettled } from "../../tmdb/client.js";
import { TTL } from "../../tmdb/lists.js";
import { readLocale } from "../../tmdb/locale.js";
import { isValidRegion } from "../../tmdb/discover.js";
import { mergeProviders, sortedCountries } from "../../content/reference.js";
import { publicCache } from "../../cacheHeaders.js";
import { BAD_REQUEST, OK } from "../../httpStatus.js";

// Genres, countries, streaming services, certifications: they rarely change.

export const reference = new Hono();

const BROWSER_SECONDS = 60;
const cached = (c, body, ttl) =>
  c.json(body, OK, publicCache(ttl, BROWSER_SECONDS));

// The same list for movies and for TV; a half that fails is left empty.
const both = (c, paths, opts) =>
  tmdbFetchAllSettled(
    c.env,
    paths.map((path) => ({ path, opts })),
  );

reference.get("/genres", async (c) => {
  const opts = { ttl: TTL.genres, language: readLocale(c).language };
  const [movie, tv] = await both(
    c,
    ["/genre/movie/list", "/genre/tv/list"],
    opts,
  );
  const body = { movie: movie?.genres ?? [], tv: tv?.genres ?? [] };
  return cached(c, body, TTL.genres);
});

reference.get("/watch/regions", async (c) => {
  const raw = await tmdbFetch(
    c.env,
    "/watch/providers/regions",
    {},
    { ttl: TTL.watch, language: readLocale(c).language },
  );
  const regions = sortedCountries(raw.results ?? []);
  return cached(c, { regions }, TTL.watch);
});

const PROVIDER_TYPES = { movie: ["movie"], tv: ["tv"], all: ["movie", "tv"] };

reference.get("/watch/providers", async (c) => {
  const locale = readLocale(c);
  const region = c.req.query("region") || locale.region;
  if (!isValidRegion(region ?? "")) {
    return c.json({ error: "Bad or missing region" }, BAD_REQUEST);
  }
  const type = c.req.query("type") ?? "all";
  if (!Object.hasOwn(PROVIDER_TYPES, type)) {
    return c.json({ error: "Bad type" }, BAD_REQUEST);
  }
  const opts = { ttl: TTL.watch, language: locale.language };
  const lists = await tmdbFetchAllSettled(
    c.env,
    PROVIDER_TYPES[type].map((kind) => ({
      path: `/watch/providers/${kind}`,
      params: { watch_region: region },
      opts,
    })),
  );
  const providers = mergeProviders(lists, region);
  return cached(c, { region, providers }, TTL.watch);
});

reference.get("/config/locales", async (c) => {
  const opts = { ttl: TTL.config, language: readLocale(c).language };
  const [translations, countries] = await both(
    c,
    ["/configuration/primary_translations", "/configuration/countries"],
    opts,
  );
  const body = {
    languages: Array.isArray(translations) ? translations : [],
    countries: sortedCountries(Array.isArray(countries) ? countries : []),
  };
  return cached(c, body, TTL.config);
});

// What each country's certifications mean, to label a title's certification.
reference.get("/certifications", async (c) => {
  const [movie, tv] = await both(
    c,
    ["/certification/movie/list", "/certification/tv/list"],
    { ttl: TTL.certifications },
  );
  const body = {
    movie: movie?.certifications ?? {},
    tv: tv?.certifications ?? {},
  };
  return cached(c, body, TTL.certifications);
});
