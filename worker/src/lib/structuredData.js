// schema.org JSON-LD builders, shared by the /api/meta edge-injection route.
// Mirrors (deliberately duplicated, not imported — different runtime/package)
// the inline jsonLd objects the frontend pages build in
// Frontend/src/pages/app/{Movie,Show,Person,Episode}Page.jsx. Keep the two in
// sync when either changes.

const BASE_URL = "https://watchpapa.tv";
const TMDB_IMG = "https://image.tmdb.org/t/p";
const MAX_BIOGRAPHY_LENGTH = 500;
const MAX_COLLECTION_PARTS = 20;

export function img(path, size = "w500") {
  return path ? `${TMDB_IMG}/${size}${path}` : null;
}

// A property is only stated when there is something to say.
const whenSet = (properties) =>
  Object.fromEntries(Object.entries(properties).filter(([, value]) => value));

const thing = (type) => ({
  "@context": "https://schema.org",
  "@type": type,
});

const tmdbId = (entity) => ({
  "@type": "PropertyValue",
  name: "TMDB ID",
  value: String(entity.tmdb_id),
});

const genreNames = (entity) =>
  entity.genres?.length > 0 ? entity.genres.map((genre) => genre.name) : null;

const seriesOf = (show) =>
  show?.name ? { "@type": "TVSeries", name: show.name } : null;

export function movieJsonLd(movie) {
  return {
    ...thing("Movie"),
    name: movie.title,
    ...whenSet({
      description: movie.overview,
      datePublished: movie.release_date,
      image: img(movie.poster_path),
      duration: movie.runtime ? `PT${movie.runtime}M` : null,
      genre: genreNames(movie),
    }),
    identifier: tmdbId(movie),
  };
}

export function tvSeriesJsonLd(show) {
  return {
    ...thing("TVSeries"),
    name: show.name,
    ...whenSet({
      description: show.overview,
      datePublished: show.first_air_date,
      endDate: show.status === "Ended" ? show.last_air_date : null,
      image: img(show.poster_path),
      numberOfSeasons: show.number_of_seasons,
      numberOfEpisodes: show.number_of_episodes,
      genre: genreNames(show),
    }),
    identifier: tmdbId(show),
  };
}

export function tvSeasonJsonLd(season, show) {
  return {
    ...thing("TVSeason"),
    name: season.name,
    seasonNumber: season.season_number,
    ...whenSet({
      description: season.overview,
      datePublished: season.air_date,
      image: img(season.poster_path),
      partOfSeries: seriesOf(show),
    }),
  };
}

export function tvEpisodeJsonLd(episode, season, show) {
  return {
    ...thing("TVEpisode"),
    name: episode.name,
    episodeNumber: episode.episode_number,
    ...whenSet({
      partOfSeason: season
        ? { "@type": "TVSeason", seasonNumber: season.season_number }
        : null,
      partOfSeries: seriesOf(show),
      description: episode.overview,
      datePublished: episode.air_date,
    }),
  };
}

export function personJsonLd(person) {
  const birthPlace = person.place_of_birth;
  return {
    ...thing("Person"),
    name: person.name,
    ...whenSet({
      description: person.biography?.slice(0, MAX_BIOGRAPHY_LENGTH),
      image: img(person.profile_path, "w342"),
      birthDate: person.birthday,
      birthPlace: birthPlace ? { "@type": "Place", name: birthPlace } : null,
      jobTitle: person.known_for_department,
    }),
    identifier: tmdbId(person),
  };
}

const partsOf = (collection) =>
  collection.parts?.length > 0
    ? collection.parts
        .slice(0, MAX_COLLECTION_PARTS)
        .map((part) => ({ "@type": "Movie", name: part.title ?? part.name }))
    : null;

export function collectionJsonLd(collection) {
  return {
    ...thing("Collection"),
    name: collection.name,
    ...whenSet({
      description: collection.overview,
      image: img(collection.poster_path),
      hasPart: partsOf(collection),
    }),
  };
}

// items: [{ label, path }], root first. The last has no `path`, as in the
// frontend's Breadcrumbs.
export function breadcrumbJsonLd(items) {
  return {
    ...thing("BreadcrumbList"),
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.label,
      ...(item.path && { item: `${BASE_URL}${item.path}` }),
    })),
  };
}

export function organizationJsonLd() {
  return {
    ...thing("Organization"),
    name: "watchpapa",
    url: BASE_URL,
    logo: `${BASE_URL}/logo_v3.1.png`,
  };
}

export function websiteJsonLd() {
  return {
    ...thing("WebSite"),
    name: "watchpapa",
    url: BASE_URL,
    potentialAction: {
      "@type": "SearchAction",
      target: `${BASE_URL}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}
