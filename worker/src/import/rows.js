import { filmKey } from "./filmKey.js";

// Pure steps between what the user uploaded and what gets saved.

// Splits a chunk of films into those TMDB knows (filmKey -> id) and the labels
// of the others. `matches[i]` belongs to `films[i]`.
export function sortMatches(films, matches) {
  const resolved = {};
  const unresolved = [];
  films.forEach((film, i) => {
    if (matches[i]) {
      resolved[filmKey(film)] = matches[i].tmdbId;
    } else {
      unresolved.push(`${film.name} (${film.year})`);
    }
  });
  return { resolved, unresolved };
}

function withTmdbIds(sources, resolved, toRow) {
  return sources.flatMap((source) => {
    const tmdbId = resolved[filmKey(source)];
    return tmdbId ? [toRow(tmdbId, source)] : [];
  });
}

// The uploaded ratings and watchlist entries whose film is in `resolved`.
export function rowsToCommit({ ratingsSrc = [], watchlistSrc = [] }, resolved) {
  return {
    ratings: withTmdbIds(ratingsSrc, resolved, (tmdbId, source) => ({
      tmdbId,
      value: source.value,
      ratedAt: source.ratedAt,
    })),
    watchlistItems: withTmdbIds(watchlistSrc, resolved, (tmdbId, source) => ({
      tmdbId,
      watched: source.watched,
    })),
  };
}

export const EMPTY_RESULT = Object.freeze({
  ratingsImported: 0,
  ratingsSkipped: 0,
  watchlistAdded: 0,
  watchlistSkipped: 0,
});

export function addResults(total, chunk) {
  return Object.fromEntries(
    Object.keys(EMPTY_RESULT).map((key) => [key, total[key] + chunk[key]]),
  );
}
