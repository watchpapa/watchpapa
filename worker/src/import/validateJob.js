// Pure check of the body of POST /api/import/jobs:
//   { uniqueFilms: [{name, year, uri?}], ratingsSrc: [{name, year, uri?, value, ratedAt?}],
//     watchlistSrc: [{name, year, uri?, watched}], watchlistId?, newWatchlistName?,
//     conflictMode: 'skip'|'overwrite' }
// Answers { error } or { job }, the payload to store.

import { isValidDateStr } from "../time/dates.js";

const MAX_FILMS = 5000;
const MAX_NAME_LENGTH = 300;
const MAX_URI_LENGTH = 500;
const MAX_WATCHLIST_NAME_LENGTH = 100;
const FIRST_FILM_YEAR = 1888;
const LAST_FILM_YEAR = 2200;
const MIN_RATING = 1;
const MAX_RATING = 10;
const CONFLICT_MODES = ["skip", "overwrite"];

const isMissing = (value) => (value ?? null) === null;

export function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

function isValidYear(year) {
  return (
    typeof year === "string" &&
    /^\d{4}$/.test(year) &&
    Number(year) >= FIRST_FILM_YEAR &&
    Number(year) <= LAST_FILM_YEAR
  );
}

function isValidUri(uri) {
  return (
    isMissing(uri) || (typeof uri === "string" && uri.length <= MAX_URI_LENGTH)
  );
}

function isValidFilm(film) {
  return Boolean(
    typeof film?.name === "string" &&
      film.name.trim() &&
      film.name.length <= MAX_NAME_LENGTH &&
      isValidYear(film.year) &&
      isValidUri(film.uri),
  );
}

function ratingError(rating) {
  if (!isValidFilm(rating)) {
    return "ratingsSrc[] has an invalid film";
  }
  const { value, ratedAt } = rating;
  if (!Number.isInteger(value) || value < MIN_RATING || value > MAX_RATING) {
    return "ratingsSrc[].value must be an integer 1-10";
  }
  if (!isMissing(ratedAt) && !isValidDateStr(ratedAt)) {
    return "ratingsSrc[].ratedAt must be YYYY-MM-DD";
  }
  return null;
}

function watchlistEntryError(entry) {
  if (!isValidFilm(entry)) {
    return "watchlistSrc[] has an invalid film";
  }
  return typeof entry.watched === "boolean"
    ? null
    : "watchlistSrc[].watched must be a boolean";
}

function filmListError(films) {
  if (!Array.isArray(films) || films.length === 0) {
    return "uniqueFilms must be a non-empty array";
  }
  return films.length > MAX_FILMS
    ? `Maximum ${MAX_FILMS} films per import`
    : null;
}

function sourceListError(name, list) {
  return Array.isArray(list) && list.length <= MAX_FILMS
    ? null
    : `${name} must be an array of at most ${MAX_FILMS}`;
}

// The first thing wrong with the lists, in the order the lists are listed.
function listsError({ uniqueFilms, ratingsSrc, watchlistSrc }) {
  return (
    filmListError(uniqueFilms) ??
    sourceListError("ratingsSrc", ratingsSrc) ??
    sourceListError("watchlistSrc", watchlistSrc)
  );
}

function entriesError({ uniqueFilms, ratingsSrc, watchlistSrc }) {
  if (!uniqueFilms.every(isValidFilm)) {
    return `each film needs a non-empty name (<=${MAX_NAME_LENGTH} chars), a 4-digit year, and an optional uri (<=${MAX_URI_LENGTH} chars)`;
  }
  for (const rating of ratingsSrc) {
    const error = ratingError(rating);
    if (error) {
      return error;
    }
  }
  for (const entry of watchlistSrc) {
    const error = watchlistEntryError(entry);
    if (error) {
      return error;
    }
  }
  return null;
}

function targetError({ watchlistSrc, watchlistId, newWatchlistName }) {
  const hasNoTarget = isMissing(watchlistId) && !newWatchlistName?.trim();
  if (watchlistSrc.length > 0 && hasNoTarget) {
    return "Provide watchlistId or newWatchlistName";
  }
  return isMissing(watchlistId) || isPositiveInteger(Number(watchlistId))
    ? null
    : "watchlistId must be a positive integer";
}

function toPayload(request) {
  const name = request.newWatchlistName?.trim();
  return {
    uniqueFilms: request.uniqueFilms,
    ratingsSrc: request.ratingsSrc,
    watchlistSrc: request.watchlistSrc,
    watchlistId: isMissing(request.watchlistId)
      ? null
      : Number(request.watchlistId),
    newWatchlistName: name?.slice(0, MAX_WATCHLIST_NAME_LENGTH) || null,
    conflictMode: request.conflictMode,
  };
}

export function parseJobRequest(body) {
  const request = { ratingsSrc: [], watchlistSrc: [], ...body };
  if (!CONFLICT_MODES.includes(request.conflictMode)) {
    return { error: "conflictMode must be 'skip' or 'overwrite'" };
  }
  const error =
    listsError(request) ?? entriesError(request) ?? targetError(request);
  if (error) {
    return { error };
  }
  return { job: toPayload(request) };
}
