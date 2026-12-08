// Picks one country's values out of what TMDB sends for every country at once.
// The region is never sent to TMDB for this: it would split the edge cache.

// TMDB release types: 1 premiere, 2 limited theatrical, 3 theatrical, 4 digital,
// 5 physical, 6 TV. Best first.
const THEATRICAL = 3;
const LIMITED_THEATRICAL = 2;
const DIGITAL = 4;
const TV = 6;
const RELEASE_TYPE_PRIORITY = [THEATRICAL, LIMITED_THEATRICAL, DIGITAL, TV];
const DATE_LENGTH = "YYYY-MM-DD".length;

const inRegion = (list, region) =>
  (list?.results ?? []).find((entry) => entry.iso_3166_1 === region);

const datesOfType = (releases, type) =>
  releases
    .filter((release) => release.type === type && release.release_date)
    .map((release) => release.release_date.slice(0, DATE_LENGTH))
    .sort();

// { date, type }: the earliest date of the best release type, or null.
export function pickRegionalRelease(releaseDates, region) {
  const entry = region ? inRegion(releaseDates, region) : null;
  for (const type of entry ? RELEASE_TYPE_PRIORITY : []) {
    const [date] = datesOfType(entry.release_dates ?? [], type);
    if (date) {
      return { date, type };
    }
  }
  return null;
}

// A movie's certification sits on its release rows; take the first one set.
export function movieCertification(movie, region) {
  const releases = region
    ? inRegion(movie.release_dates, region)?.release_dates
    : null;
  const found = (releases ?? []).find((release) => release.certification);
  return found?.certification || null;
}

export function showCertification(show, region) {
  const entry = region ? inRegion(show.content_ratings, region) : null;
  return entry?.rating || null;
}
