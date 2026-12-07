// Thin TMDB v3 client for the Worker.
//
// Caching: we rely on Cloudflare's edge cache via `fetch(url, { cf: { cacheEverything,
// cacheTtl } })` rather than explicit `caches.default` calls — on the Free plan those
// share the 50-subrequest budget, so one `fetch()` per TMDB hit (warm or cold) is the
// cheapest option. The cache key is the full URL, api_key included, so every URL is
// built the same way (see buildUrl).
//
// Rate limiting: no cross-isolate limiter is possible, so we lean on caching and do a
// small bounded retry on 429/5xx honouring Retry-After.

import {
  INTERNAL_SERVER_ERROR,
  NOT_FOUND,
  SERVICE_UNAVAILABLE,
  TOO_MANY_REQUESTS,
} from "../httpStatus.js";
import { DEFAULT_LANGUAGE } from "./language.js";

const BASE = "https://api.themoviedb.org/3";
const DEFAULT_TTL_SECONDS = 3600;
const MS_PER_SECOND = 1000;
const MAX_RETRY_AFTER_MS = 5000;
const FIRST_BACKOFF_MS = 300;
const MAX_ERROR_BODY_LENGTH = 200;

export class TmdbError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "TmdbError";
    this.status = status;
  }
}

export class TmdbNotFound extends TmdbError {
  constructor(message = "Not found on TMDB") {
    super(NOT_FOUND, message);
    this.name = "TmdbNotFound";
  }
}

// `language` is set right after `api_key`, before `params`, on every call site —
// keeping that position stable matters because Cloudflare's edge cache keys on
// the full URL, so a caller-supplied `language` (or any `params` key) naturally
// partitions the cache without any extra work.
function buildUrl(path, params, apiKey, language = DEFAULT_LANGUAGE) {
  const u = new URL(BASE + path);
  u.searchParams.set("api_key", apiKey);
  u.searchParams.set("language", language);
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v === undefined || v === null || v === "") continue;
    u.searchParams.set(k, String(v));
  }
  return u.toString();
}

export { buildUrl };

// Retry-After when TMDB sends one (capped), otherwise a doubling backoff.
function retryDelayMs(res, attempt) {
  const retryAfter = Number.parseInt(res.headers.get("retry-after") ?? "", 10);
  return Number.isFinite(retryAfter)
    ? Math.min(retryAfter * MS_PER_SECOND, MAX_RETRY_AFTER_MS)
    : FIRST_BACKOFF_MS * 2 ** attempt;
}

function isRetryable(status) {
  return status === TOO_MANY_REQUESTS || status >= INTERNAL_SERVER_ERROR;
}

async function toError(res, path, apiKey) {
  if (res.status === NOT_FOUND) {
    return new TmdbNotFound();
  }
  const body = await res.text().catch(() => "");
  // Redact before cutting: a cut through the key would leave part of it.
  const redacted = body
    .replaceAll(apiKey, "[redacted]")
    .slice(0, MAX_ERROR_BODY_LENGTH);
  return new TmdbError(
    res.status,
    `TMDB ${res.status} for ${path}: ${redacted}`,
  );
}

// GET a TMDB JSON resource. `ttl` is the edge cache TTL in seconds.
export async function tmdbFetch(
  env,
  path,
  params,
  { ttl = DEFAULT_TTL_SECONDS, retries = 2, language = DEFAULT_LANGUAGE } = {},
) {
  const apiKey = env.TMDB_API_KEY_SECRET;
  if (!apiKey) {
    throw new TmdbError(SERVICE_UNAVAILABLE, "TMDB API key not configured");
  }

  const url = buildUrl(path, params, apiKey, language);

  for (let attempt = 0; ; attempt += 1) {
    const res = await fetch(url, {
      headers: { accept: "application/json" },
      cf: { cacheEverything: true, cacheTtl: ttl },
    });
    if (res.ok) {
      return res.json();
    }
    if (!isRetryable(res.status) || attempt >= retries) {
      throw await toError(res, path, apiKey);
    }
    await new Promise((r) => setTimeout(r, retryDelayMs(res, attempt)));
  }
}

// Fetch several TMDB resources, tolerating individual failures (returns null for those).
export async function tmdbFetchAllSettled(env, requests) {
  const settled = await Promise.allSettled(
    requests.map((r) => tmdbFetch(env, r.path, r.params, r.opts)),
  );
  return settled.map((s) => (s.status === "fulfilled" ? s.value : null));
}
