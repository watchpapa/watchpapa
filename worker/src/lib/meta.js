// Builds the <head> tag values the Pages Function (Frontend/functions/_middleware.js)
// injects into the SPA shell for non-JS crawlers (social unfurlers, weaker search
// engines) — and that react-helmet-async reconciles to on hydration for everyone
// else. See worker/src/routes/meta.js for the HTTP layer.

import {
  img,
  movieJsonLd,
  tvSeriesJsonLd,
  tvSeasonJsonLd,
  tvEpisodeJsonLd,
  personJsonLd,
  collectionJsonLd,
  breadcrumbJsonLd,
  organizationJsonLd,
  websiteJsonLd,
} from "./structuredData.js";
import { NOT_FOUND, OK } from "../httpStatus.js";

const BASE_URL = "https://watchpapa.tv";
const SITE_NAME = "watchpapa";
const MAX_DESCRIPTION_LENGTH = 200;
const DEFAULT_DESC =
  "Discover and track films, shows, and people. Browse popular movies and TV shows, explore cast and crew, check upcoming releases — all in one place.";

const pageTitle = (text) => (text ? `${text} — ${SITE_NAME}` : SITE_NAME);

const description = (text) =>
  (text || DEFAULT_DESC).slice(0, MAX_DESCRIPTION_LENGTH);

const page = (path, tags) => ({
  httpStatus: OK,
  noindex: false,
  canonical: `${BASE_URL}${path}`,
  jsonLd: [],
  ...tags,
});

export function notFound() {
  return {
    httpStatus: NOT_FOUND,
    noindex: true,
    title: `Page not found — ${SITE_NAME}`,
    description: DEFAULT_DESC,
    jsonLd: [],
  };
}

const backdropOrPoster = (entity) =>
  img(entity.backdrop_path, "w1280") ?? img(entity.poster_path);

const MOVIES = { label: "Movies", path: "/movies" };
const SHOWS = { label: "Shows", path: "/shows" };
const PEOPLE = { label: "People", path: "/people" };
const COLLECTIONS = { label: "Collections", path: "/collections" };

const showCrumb = (show) => ({
  label: show.name,
  path: `/shows/${show.tmdb_id}`,
});

// One builder per kind of page; each gets what routes/meta.js loaded for it.
const PAGES = {
  movie: ({ movie, path }) => {
    const year = movie.release_date?.slice(0, "YYYY".length);
    return page(path, {
      title: pageTitle(year ? `${movie.title} (${year})` : movie.title),
      description: description(movie.overview),
      ogType: "video.movie",
      ogImage: backdropOrPoster(movie),
      jsonLd: [
        movieJsonLd(movie),
        breadcrumbJsonLd([MOVIES, { label: movie.title }]),
      ],
    });
  },
  show: ({ show, path }) =>
    page(path, {
      title: pageTitle(show.name),
      description: description(show.overview),
      ogType: "video.tv_show",
      ogImage: backdropOrPoster(show),
      jsonLd: [
        tvSeriesJsonLd(show),
        breadcrumbJsonLd([SHOWS, { label: show.name }]),
      ],
    }),
  season: ({ season, show, path }) =>
    page(path, {
      title: pageTitle(`${season.name} — ${show.name}`),
      description: description(season.overview || show.overview),
      ogType: "website",
      ogImage: img(season.poster_path) ?? backdropOrPoster(show),
      jsonLd: [
        tvSeasonJsonLd(season, show),
        breadcrumbJsonLd([SHOWS, showCrumb(show), { label: season.name }]),
      ],
    }),
  episode: ({ episode, season, show, path }) =>
    page(path, {
      title: pageTitle(`${episode.name} — ${show.name} ${season.name}`),
      description: description(episode.overview || show.overview),
      ogType: "video.episode",
      ogImage: img(episode.poster_path) ?? backdropOrPoster(show),
      jsonLd: [
        tvEpisodeJsonLd(episode, season, show),
        breadcrumbJsonLd([
          SHOWS,
          showCrumb(show),
          {
            label: season.name,
            path: `/shows/${show.tmdb_id}/seasons/${season.season_number}`,
          },
          { label: episode.name },
        ]),
      ],
    }),
  person: ({ person, path }) =>
    page(path, {
      title: pageTitle(person.name),
      description: description(person.biography),
      ogType: "profile",
      ogImage: img(person.profile_path, "w780"),
      jsonLd: [
        personJsonLd(person),
        breadcrumbJsonLd([PEOPLE, { label: person.name }]),
      ],
    }),
  collection: ({ collection, path }) =>
    page(path, {
      title: pageTitle(collection.name),
      description: description(collection.overview),
      ogType: "website",
      ogImage: backdropOrPoster(collection),
      jsonLd: [
        collectionJsonLd(collection),
        breadcrumbJsonLd([COLLECTIONS, { label: collection.name }]),
      ],
    }),
  home: () =>
    page("/", {
      title: pageTitle("Discover Films, Shows & People"),
      description: description(),
      jsonLd: [organizationJsonLd(), websiteJsonLd()],
    }),
  static: ({ path, staticTitle, staticDescription }) =>
    page(path, {
      title: pageTitle(staticTitle),
      description: description(staticDescription),
    }),
};

export function buildMeta(kind, payload) {
  return Object.hasOwn(PAGES, kind) ? PAGES[kind](payload) : notFound();
}
