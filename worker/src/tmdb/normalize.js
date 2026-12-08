// TMDB detail payloads in the shapes the frontend reads: the field names of the
// old database mirror (`tmdb_id`, `title`/`name`, `tmdb_vote_avg`, ...), with
// `id === tmdb_id`. Image paths stay TMDB paths.
//
// `opts` is the locale: { native, region } (see fields.js and regional.js).

import { isNsfw } from "./nsfw.js";
import { toCard } from "./cards.js";
import { filmography, flatAggregateCredits, flatCredits } from "./credits.js";
import { genreList, keywordList, numberOrZero, pickTitle } from "./fields.js";
import {
  movieCertification,
  pickRegionalRelease,
  showCertification,
} from "./regional.js";
import { compactWatchProviders } from "./watchProviders.js";

const textsOf = (raw) => ({
  overview: raw.overview ?? "",
  tagline: raw.tagline ?? "",
});

const imagesOf = (raw) => ({
  poster_path: raw.poster_path ?? null,
  backdrop_path: raw.backdrop_path ?? null,
});

// What a movie and a show describe in the same way.
const commonFields = (raw, { mediaType, certification, region }) => ({
  ...imagesOf(raw),
  tmdb_popularity: numberOrZero(raw.popularity),
  tmdb_vote_avg: numberOrZero(raw.vote_average),
  tmdb_vote_count: numberOrZero(raw.vote_count),
  adult: Boolean(raw.adult),
  nsfw: isNsfw(raw, mediaType),
  keywords: keywordList(raw),
  watch_providers: compactWatchProviders(raw["watch/providers"]),
  genres: genreList(raw.genres),
  genre_ids: raw.genres?.map((genre) => genre.id) ?? [],
  certification,
  certification_region: certification ? region : null,
});

const collectionOf = (movie) =>
  movie.belongs_to_collection
    ? {
        id: movie.belongs_to_collection.id,
        name: movie.belongs_to_collection.name ?? "",
        ...imagesOf(movie.belongs_to_collection),
      }
    : null;

// The primary date and, when the region has its own, that one.
function releaseDatesOf(movie, region) {
  const regional = pickRegionalRelease(movie.release_dates, region);
  const primary = movie.release_date || null;
  return {
    release_date: primary,
    release_date_regional: regional?.date ?? null,
    release_date_effective: regional?.date ?? primary,
    release_region: regional ? region : null,
  };
}

const moneyOf = (movie) => ({
  runtime: movie.runtime ?? null,
  budget: movie.budget ?? 0,
  revenue: movie.revenue ?? 0,
});

export function normalizeMovie(movie, opts = {}) {
  const { cast, crew } = flatCredits(movie.credits);
  const certification = movieCertification(movie, opts.region);
  return {
    type: "movie",
    id: movie.id,
    tmdb_id: movie.id,
    title: pickTitle({
      translated: movie.title,
      original: movie.original_title,
      originalLanguage: movie.original_language,
      native: opts.native,
    }),
    original_title: movie.original_title ?? "",
    original_language: movie.original_language ?? null,
    ...textsOf(movie),
    status: movie.status ?? null,
    ...releaseDatesOf(movie, opts.region),
    ...moneyOf(movie),
    ...commonFields(movie, {
      mediaType: "movie",
      certification,
      region: opts.region,
    }),
    collection: collectionOf(movie),
    cast,
    crew,
  };
}

const episodeToAir = (episode) =>
  episode
    ? {
        air_date: episode.air_date,
        season_number: episode.season_number,
        episode_number: episode.episode_number,
        name: episode.name,
      }
    : null;

const seasonSummary = (season) => ({
  id: season.id,
  name: season.name,
  season_number: season.season_number,
  air_date: season.air_date || null,
  poster_path: season.poster_path ?? null,
  episode_count: season.episode_count ?? 0,
  overview: season.overview ?? "",
});

const runOf = (show) => ({
  type_label: show.type ?? null,
  status: show.status ?? null,
  in_production: Boolean(show.in_production),
  first_air_date: show.first_air_date || null,
  last_air_date: show.last_air_date || null,
});

const lengthOf = (show) => ({
  number_of_seasons: show.number_of_seasons ?? 0,
  number_of_episodes: show.number_of_episodes ?? 0,
  episode_run_time: Array.isArray(show.episode_run_time)
    ? (show.episode_run_time[0] ?? null)
    : null,
});

const showCredits = (show) =>
  show.aggregate_credits
    ? flatAggregateCredits(show.aggregate_credits)
    : flatCredits(show.credits);

export function normalizeShow(show, opts = {}) {
  const { cast, crew } = showCredits(show);
  const certification = showCertification(show, opts.region);
  return {
    type: "show",
    id: show.id,
    tmdb_id: show.id,
    name: pickTitle({
      translated: show.name,
      original: show.original_name,
      originalLanguage: show.original_language,
      native: opts.native,
    }),
    original_name: show.original_name ?? "",
    original_language: show.original_language ?? null,
    ...textsOf(show),
    ...runOf(show),
    ...lengthOf(show),
    ...commonFields(show, {
      mediaType: "tv",
      certification,
      region: opts.region,
    }),
    next_episode_to_air: episodeToAir(show.next_episode_to_air),
    last_episode_to_air: episodeToAir(show.last_episode_to_air),
    seasons: (show.seasons ?? []).map(seasonSummary),
    cast,
    crew,
  };
}

// The caller may have filled in `overview` from the collection's translations.
export function normalizeCollection(raw, opts = {}) {
  const locale = { native: opts.native, region: opts.region };
  return {
    type: "collection",
    id: raw.id,
    tmdb_id: raw.id,
    name: raw.name ?? "",
    overview: raw.overview ?? "",
    ...imagesOf(raw),
    parts: (raw.parts ?? []).map((part) => toCard("movie", part, locale)),
  };
}

const episodeFields = (episode, seasonNumber) => ({
  name: episode.name ?? `Episode ${episode.episode_number}`,
  episode_number: episode.episode_number,
  season_number: seasonNumber,
  overview: episode.overview ?? "",
  air_date: episode.air_date || null,
  runtime: episode.runtime ?? null,
  poster_path: episode.still_path ?? null, // the UI calls a still a poster
  tmdb_vote_avg: numberOrZero(episode.vote_average),
});

export function normalizeSeason(season, showId) {
  return {
    type: "season",
    id: season.id,
    tmdb_id: season.id,
    show_id: showId,
    name: season.name ?? `Season ${season.season_number}`,
    season_number: season.season_number,
    overview: season.overview ?? "",
    air_date: season.air_date || null,
    poster_path: season.poster_path ?? null,
    episodes: (season.episodes ?? []).map((episode) => ({
      id: episode.id,
      tmdb_id: episode.id,
      ...episodeFields(episode, episode.season_number ?? season.season_number),
    })),
  };
}

export function normalizeEpisode(episode, showId) {
  const guests = episode.credits?.guest_stars ?? episode.guest_stars;
  const { cast, crew } = flatCredits(episode.credits, guests);
  return {
    type: "episode",
    id: episode.id,
    tmdb_id: episode.id,
    show_id: showId,
    ...episodeFields(episode, episode.season_number),
    cast,
    crew,
  };
}

// Person rows keep one entry per role or job; the frontend merges same titles.
const lifeOf = (person) => ({
  birthday: person.birthday || null,
  deathday: person.deathday || null,
  place_of_birth: person.place_of_birth ?? null,
  profile_path: person.profile_path ?? null,
});

export function normalizePerson(person, opts = {}) {
  const aliases = person.also_known_as;
  return {
    type: "person",
    id: person.id,
    tmdb_id: person.id,
    name: person.name ?? "",
    biography: person.biography ?? "",
    ...lifeOf(person),
    popularity: numberOrZero(person.popularity),
    adult: Boolean(person.adult),
    known_for_department: person.known_for_department ?? null,
    also_known_as: Array.isArray(aliases) ? aliases : [],
    credits: filmography(person.combined_credits, opts.native),
  };
}
