// The hundred best rated films or shows of all time. One list for everybody, so
// that a day's first visit fills the edge cache for all the others.

import { addDays } from "../time/dates.js";
import { toCard } from "./cards.js";
import { tmdbFetch } from "./client.js";
import { TTL } from "./lists.js";
import { filterNsfw, withoutKeywordsParam } from "./nsfw.js";

const TOP_SIZE = 100;
// TMDB answers twenty at a time. The sixth page covers what the filter drops.
const PAGES = 6;
// Few votes put whatever is new and loved by its first viewers on top.
const MIN_VOTES = { movie: 8000, tv: 2500 };
const DATE_FILTER = {
  movie: "primary_release_date.lte",
  tv: "first_air_date.lte",
};
// A new hit's score still falls for a while.
const MIN_AGE_DAYS = 365;

const pageParams = (type, page, today) => ({
  page,
  include_adult: false,
  sort_by: "vote_average.desc",
  "vote_count.gte": MIN_VOTES[type],
  [DATE_FILTER[type]]: addDays(today, -MIN_AGE_DAYS),
  without_keywords: withoutKeywordsParam(),
});

// A title can sit on two pages if the order shifted between the two requests.
const eachOnce = (rows) => [
  ...new Map(rows.map((row) => [row.id, row])).values(),
];

// `type` is TMDB's "movie" or "tv"; `today` is "YYYY-MM-DD".
export async function loadTop(env, { type, locale, today }) {
  const { language, native } = locale;
  const pages = await Promise.all(
    Array.from({ length: PAGES }, (_, index) =>
      tmdbFetch(env, `/discover/${type}`, pageParams(type, index + 1, today), {
        ttl: TTL.top,
        language,
      }),
    ),
  );
  const rows = eachOnce(pages.flatMap((raw) => raw.results ?? []));
  const cardType = type === "tv" ? "show" : "movie";
  return filterNsfw(rows, false, type)
    .slice(0, TOP_SIZE)
    .map((row) => toCard(cardType, row, { native }));
}
