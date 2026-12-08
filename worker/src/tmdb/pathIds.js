// What may become part of a TMDB address: plain digits, as a number or as text.
// Anything else could name another endpoint.

const DIGITS = /^\d+$/;

export const isSeasonNumber = (value) => DIGITS.test(String(value));

export const isTmdbId = (value) => isSeasonNumber(value) && Number(value) > 0;

const hasItemId = (item) => isTmdbId(item.id);
const hasSeasonIds = (item) =>
  isTmdbId(item.showId) && isSeasonNumber(item.seasonNumber);

const CHECKS = {
  movie: hasItemId,
  show: hasItemId,
  person: hasItemId,
  season: hasSeasonIds,
  episode: hasSeasonIds,
};

// For an item of POST /batch; false for a type there is no card for.
export const hasValidPathIds = (item) =>
  Object.hasOwn(CHECKS, item.type) && CHECKS[item.type](item);
