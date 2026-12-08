// TMDB's /search/multi answers movies, shows and people in one list, in its own
// order of relevance, which is kept.

import { isNsfw } from "./nsfw.js";
import { numberOrZero, pickTitle, yearOf } from "./fields.js";

const RESULT_TYPES = { movie: "movie", tv: "show", person: "person" };

const personResult = (row) => ({
  type: "person",
  tmdbId: row.id,
  title: row.name ?? "",
  originalTitle: row.name ?? "",
  posterPath: row.profile_path ?? null,
  year: null,
  date: null,
  popularity: numberOrZero(row.popularity),
  voteAverage: 0,
  adult: Boolean(row.adult),
  nsfw: Boolean(row.adult),
});

// Movies and shows name the same things differently.
const namesOf = (row, type) =>
  type === "movie"
    ? {
        translated: row.title,
        original: row.original_title,
        date: row.release_date,
      }
    : {
        translated: row.name,
        original: row.original_name,
        date: row.first_air_date,
      };

function titleResult(row, type, native) {
  const { translated, original, date } = namesOf(row, type);
  const originalLanguage = row.original_language;
  return {
    type,
    tmdbId: row.id,
    title: pickTitle({ translated, original, originalLanguage, native }),
    originalTitle: original ?? "",
    posterPath: row.poster_path ?? null,
    year: yearOf(date),
    date: date || null,
    popularity: numberOrZero(row.popularity),
    voteAverage: numberOrZero(row.vote_average),
    adult: Boolean(row.adult),
    nsfw: isNsfw(row, type === "movie" ? "movie" : "tv"),
  };
}

const isHidden = (row) =>
  isNsfw(row, RESULT_TYPES[row.media_type] === "show" ? "tv" : "movie");

export function normalizeSearchResults(raw, includeAdult, { native } = {}) {
  return (raw?.results ?? [])
    .filter((row) => RESULT_TYPES[row.media_type])
    .filter((row) => includeAdult || !isHidden(row))
    .map((row) => {
      const type = RESULT_TYPES[row.media_type];
      return type === "person"
        ? personResult(row)
        : titleResult(row, type, native);
    });
}
