// Reads and validates the content-locale query params shared by every
// /api/content* and /api/search* route. Centralizing this keeps the TMDB
// `language`/`region` values — and therefore the edge cache-key shape — the
// same no matter which route builds the request.

import { parseIdList } from "./idList.js";
import { DEFAULT_LANGUAGE } from "./language.js";

const LANG_RE = /^[a-z]{2}-[A-Z]{2}$/;
const REGION_RE = /^[A-Z]{2}$/;
const NATIVE_RE = /^[a-z]{2}$/;
const MAX_PROVIDERS = 60;

function matchingOr(value, pattern, fallback) {
  return value && pattern.test(value) ? value : fallback;
}

// "8|337" -> [8, 337]; anything that is not a positive number is dropped.
function parseProviders(raw) {
  if (!raw) {
    return [];
  }
  return parseIdList(raw)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, MAX_PROVIDERS);
}

// { language: "pl-PL", region: "PL"|null, native: "pl"|null, includeAdult, providers: number[] }
export function readLocale(c) {
  return {
    language: matchingOr(c.req.query("lang"), LANG_RE, DEFAULT_LANGUAGE),
    region: matchingOr(c.req.query("region"), REGION_RE, null),
    native: matchingOr(c.req.query("native"), NATIVE_RE, null),
    // Search kept its original camelCase param; content routes use snake_case.
    // Accept both everywhere so either caller shape works.
    includeAdult:
      c.req.query("include_adult") === "true" ||
      c.req.query("includeAdult") === "true",
    providers: parseProviders(c.req.query("providers")),
  };
}
