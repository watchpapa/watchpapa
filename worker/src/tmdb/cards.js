// The small shape used in lists and by POST /batch. `raw` is a list item from
// /movie/popular and the like, or a full detail payload.
//
// `extra` carries the locale ({ native, region }) and, for seasons and episodes,
// what only the caller knows: { showId, showTitle, adult, nsfw }.

import { isNsfw } from "./nsfw.js";
import { genreList, numberOrZero, pickTitle, yearOf } from "./fields.js";
import { pickRegionalRelease } from "./regional.js";

const genresOf = (raw) => ({
  genres: genreList(raw.genres),
  genre_ids: raw.genre_ids ?? raw.genres?.map((genre) => genre.id) ?? [],
});

const imagesOf = (raw) => ({
  poster_path: raw.poster_path ?? null,
  backdrop_path: raw.backdrop_path ?? null,
});

const ratingsOf = (raw) => ({
  tmdb_vote_avg: numberOrZero(raw.vote_average),
  tmdb_popularity: numberOrZero(raw.popularity),
});

const flagsOf = (raw, mediaType, extra) => ({
  adult: Boolean(raw.adult),
  nsfw: extra.nsfw ?? isNsfw(raw, mediaType),
});

const titlesOf = (raw, { translated, original, native }) => ({
  title: pickTitle({
    translated,
    original,
    originalLanguage: raw.original_language,
    native,
  }),
  original_title: original ?? "",
  original_language: raw.original_language ?? null,
});

function movieCard(raw, extra) {
  const regional = pickRegionalRelease(raw.release_dates, extra.region);
  const date = regional?.date ?? (raw.release_date || null);
  return {
    type: "movie",
    id: raw.id,
    ...titlesOf(raw, {
      translated: raw.title,
      original: raw.original_title,
      native: extra.native,
    }),
    overview: raw.overview ?? "",
    ...imagesOf(raw),
    date,
    date_primary: raw.release_date || null,
    year: yearOf(date),
    ...ratingsOf(raw),
    ...flagsOf(raw, "movie", extra),
    ...genresOf(raw),
    runtime: raw.runtime ?? null,
    status: raw.status ?? null,
  };
}

const airingStateOf = (raw) => ({
  status: raw.status ?? null,
  in_production: raw.in_production ?? null,
  last_air_date: raw.last_air_date || null,
});

function showCard(raw, extra) {
  return {
    type: "show",
    id: raw.id,
    ...titlesOf(raw, {
      translated: raw.name,
      original: raw.original_name,
      native: extra.native,
    }),
    overview: raw.overview ?? "",
    ...imagesOf(raw),
    date: raw.first_air_date || null,
    year: yearOf(raw.first_air_date),
    ...ratingsOf(raw),
    ...flagsOf(raw, "tv", extra),
    ...genresOf(raw),
    ...airingStateOf(raw),
  };
}

// People, seasons and episodes have no backdrop and no genres of their own.
const plainCard = ({ posterPath, date, voteAverage = 0, ...card }) => ({
  type: card.type,
  id: card.id,
  title: card.title,
  poster_path: posterPath ?? null,
  backdrop_path: null,
  date: date || null,
  year: yearOf(date),
  tmdb_vote_avg: voteAverage,
  tmdb_popularity: card.popularity ?? 0,
  adult: card.adult,
  nsfw: card.nsfw,
  genres: [],
  genre_ids: [],
});

const personCard = (raw) => ({
  ...plainCard({
    type: "person",
    id: raw.id,
    title: raw.name ?? "",
    posterPath: raw.profile_path,
    date: null,
    popularity: numberOrZero(raw.popularity),
    adult: Boolean(raw.adult),
    nsfw: Boolean(raw.adult),
  }),
  known_for_department: raw.known_for_department ?? null,
});

// A season or episode is as adult as its show.
const flagsFromShow = (extra) => ({
  adult: extra.adult ?? false,
  nsfw: extra.nsfw ?? extra.adult ?? false,
});

const showOf = (extra) => ({
  showId: extra.showId ?? null,
  showTitle: extra.showTitle ?? null,
});

const seasonCard = (raw, extra) => ({
  ...plainCard({
    type: "season",
    id: raw.id,
    title: raw.name ?? `Season ${raw.season_number}`,
    posterPath: raw.poster_path,
    date: raw.air_date,
    ...flagsFromShow(extra),
  }),
  ...showOf(extra),
  seasonNumber: raw.season_number,
});

const episodeCard = (raw, extra) => ({
  ...plainCard({
    type: "episode",
    id: raw.id,
    title: raw.name ?? `Episode ${raw.episode_number}`,
    posterPath: raw.still_path ?? raw.poster_path,
    date: raw.air_date,
    voteAverage: numberOrZero(raw.vote_average),
    ...flagsFromShow(extra),
  }),
  runtime: raw.runtime ?? null,
  ...showOf(extra),
  seasonNumber: raw.season_number,
  episodeNumber: raw.episode_number,
});

const CARDS = {
  movie: movieCard,
  show: showCard,
  person: personCard,
  season: seasonCard,
  episode: episodeCard,
};

export function toCard(type, raw, extra = {}) {
  if (!Object.hasOwn(CARDS, type)) {
    throw new RangeError(`toCard: unknown type ${type}`);
  }
  return CARDS[type](raw, extra);
}
