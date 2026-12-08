// When a movie comes out in one country.

// TMDB release types: 2 limited theatrical, 3 theatrical, 4 digital.
const KIND_OF_TYPE = { 2: "cinema", 3: "cinema", 4: "digital" };
const DATE_LENGTH = "YYYY-MM-DD".length;

const releasesIn = (movie, region) =>
  (movie.release_dates?.results ?? []).find(
    (entry) => entry.iso_3166_1 === region,
  )?.release_dates;

// Without dates for the country, TMDB's one release date is all there is.
function datedKinds(movie, region) {
  const local = releasesIn(movie, region);
  if (!local) {
    return [{ day: movie.release_date, kind: "release" }];
  }
  return local
    .filter((release) => KIND_OF_TYPE[release.type])
    .map((release) => ({
      day: release.release_date?.slice(0, DATE_LENGTH),
      kind: KIND_OF_TYPE[release.type],
    }));
}

export function movieReleases(movie, region, days) {
  const found = datedKinds(movie, region).filter((r) => days.includes(r.day));
  return [...new Map(found.map((r) => [r.kind, r])).values()];
}
