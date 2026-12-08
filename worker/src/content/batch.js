// POST /batch: one card for each of many titles in a single request, within the
// subrequest budget of the Free plan.

import { tmdbFetch } from "../tmdb/client.js";
import { orNullWhenUnknown } from "./unknown.js";
import { TTL } from "../tmdb/lists.js";
import { isNsfw } from "../tmdb/nsfw.js";
import { toCard } from "../tmdb/cards.js";
import { hasValidPathIds } from "../tmdb/pathIds.js";

// movie:ID | show:ID | person:ID | season:SHOW:N | episode:SHOW:N:M
function itemKey(item) {
  if (item.type === "season") {
    return `season:${item.showId}:${item.seasonNumber}`;
  }
  if (item.type === "episode") {
    return `episode:${item.showId}:${item.seasonNumber}:${item.episodeNumber}`;
  }
  return `${item.type}:${item.id}`;
}

// A season or an episode also needs its show.
const costOf = (item) =>
  item.type === "season" || item.type === "episode" ? 2 : 1;

// Each address once per request; null for what TMDB does not have.
function createLoader(env, language) {
  const memo = new Map();
  const load = (path, { append, ttl }) => {
    if (!memo.has(path)) {
      const params = append ? { append_to_response: append } : {};
      const request = tmdbFetch(env, path, params, { ttl, language });
      memo.set(path, orNullWhenUnknown(request));
    }
    return memo.get(path);
  };
  return {
    fetches: () => memo.size,
    movie: (id) =>
      load(`/movie/${id}`, {
        append: "release_dates,keywords",
        ttl: TTL.movie,
      }),
    show: (id) => load(`/tv/${id}`, { append: "keywords", ttl: TTL.show }),
    person: (id) => load(`/person/${id}`, { ttl: TTL.person }),
    season: (showId, number) =>
      load(`/tv/${showId}/season/${number}`, { ttl: TTL.season }),
  };
}

async function showAndSeason(loader, item) {
  return Promise.all([
    loader.show(item.showId),
    loader.season(item.showId, item.seasonNumber),
  ]);
}

// What a season or episode card takes from its show.
const showContext = (show, item) => ({
  showId: item.showId,
  showTitle: show?.name ?? null,
  adult: Boolean(show?.adult),
  nsfw: show ? isNsfw(show, "tv") : Boolean(show?.adult),
});

const titleCard = (type) => async (loader, item, locale) => {
  const raw = await loader[type](item.id);
  return raw ? toCard(type, raw, locale) : null;
};

const CARDS = {
  movie: titleCard("movie"),
  show: titleCard("show"),
  person: titleCard("person"),
  season: async (loader, item, locale) => {
    const [show, season] = await showAndSeason(loader, item);
    return season
      ? toCard("season", season, { ...locale, ...showContext(show, item) })
      : null;
  },
  episode: async (loader, item, locale) => {
    const [show, season] = await showAndSeason(loader, item);
    const episode = season?.episodes?.find(
      (e) => e.episode_number === item.episodeNumber,
    );
    return episode
      ? toCard("episode", episode, { ...locale, ...showContext(show, item) })
      : null;
  },
};

// Returns { cards: { key: card }, missing: [key] }. The budget is checked before
// each card's first await, so it counts every request the cards will make.
export async function loadCards(env, locale, { items, budget }) {
  const loader = createLoader(env, locale.language);
  const cardLocale = { native: locale.native, region: locale.region };
  const cardFor = async (item) => {
    const isOverBudget = () => loader.fetches() + costOf(item) > budget;
    if (!hasValidPathIds(item) || isOverBudget()) {
      return null;
    }
    return CARDS[item.type](loader, item, cardLocale).catch(() => null);
  };
  const found = await Promise.all(items.map(cardFor));

  const cards = {};
  const missing = [];
  items.forEach((item, i) => {
    if (found[i]) {
      cards[itemKey(item)] = found[i];
    } else {
      missing.push(itemKey(item));
    }
  });
  return { cards, missing };
}
