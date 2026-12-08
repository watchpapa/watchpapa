import { tmdbFetch } from "../tmdb/client.js";
import { DEFAULT_LANGUAGE } from "../tmdb/language.js";

// TMDB gives "" for an overview or tagline it has no translation of. One more
// (edge-cached) English request fills them in; if that fails they stay empty.
async function fillFromEnglish(env, title, { path, params, ttl }) {
  try {
    const english = await tmdbFetch(env, path, params, {
      ttl,
      language: DEFAULT_LANGUAGE,
    });
    title.overview = english.overview ?? "";
    title.tagline = english.tagline ?? "";
    if (title.overview) {
      title.overview_fallback = DEFAULT_LANGUAGE;
    }
  } catch {
    // The page works without it.
  }
}

// A movie or show page. `englishAppend` matches what POST /batch asks for, so
// the two share a cache entry.
export async function loadTitle(env, locale, request) {
  const { path, append, englishAppend, ttl, normalize } = request;
  const raw = await tmdbFetch(
    env,
    path,
    { append_to_response: append },
    { ttl, language: locale.language },
  );
  const title = normalize(raw, locale);
  if (locale.language !== DEFAULT_LANGUAGE && !title.overview) {
    const params = { append_to_response: englishAppend };
    await fillFromEnglish(env, title, { path, params, ttl });
  }
  return title;
}
