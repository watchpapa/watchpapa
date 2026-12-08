import { tmdbFetch } from "../tmdb/client.js";
import { DEFAULT_LANGUAGE } from "../tmdb/language.js";
import { TTL } from "../tmdb/lists.js";

function pickTranslation(translations, language) {
  const inLanguage = (tag) =>
    translations.find(
      (t) => `${t.iso_639_1}-${t.iso_3166_1}` === tag && t.data?.overview,
    );
  return inLanguage(language) ?? inLanguage(DEFAULT_LANGUAGE);
}

// TMDB's translations call returns every language at once, so one request
// covers both the wanted language and the English fallback.
async function fillFromTranslations(env, raw, { id, language }) {
  try {
    const answer = await tmdbFetch(
      env,
      `/collection/${id}/translations`,
      {},
      { ttl: TTL.collection, language },
    );
    const found = pickTranslation(answer.translations ?? [], language);
    if (found) {
      raw.overview = found.data.overview;
      raw.name ||= found.data.title ?? found.data.name ?? raw.name;
    }
  } catch {
    // The page works without it.
  }
}

export async function loadCollection(env, id, language) {
  const raw = await tmdbFetch(
    env,
    `/collection/${id}`,
    {},
    { ttl: TTL.collection, language },
  );
  if (!raw.overview) {
    await fillFromTranslations(env, raw, { id, language });
  }
  return raw;
}
