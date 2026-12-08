// Small readers of TMDB payloads, shared by the normalizers and cards.

const YEAR_LENGTH = 4;

export const yearOf = (date) =>
  typeof date === "string" && date.length >= YEAR_LENGTH
    ? date.slice(0, YEAR_LENGTH)
    : null;

export const numberOrZero = (value) =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

export const genreList = (genres) =>
  Array.isArray(genres) ? genres.map(({ id, name }) => ({ id, name })) : [];

// The TMDB original title when it was written in the user's "native" language
// ("original titles for my language, English for the rest").
export function pickTitle({ translated, original, originalLanguage, native }) {
  const isNative = native && originalLanguage === native;
  return isNative && original ? original : translated || original || "";
}

// Movies carry { keywords: [] }, shows { results: [] }.
export function keywordList(raw) {
  const list = raw?.keywords?.keywords ?? raw?.keywords?.results ?? [];
  return Array.isArray(list) ? list.map(({ id, name }) => ({ id, name })) : [];
}
