// What the profile says about a user's ratings and watch diary.
import { cardKey, itemFromRow } from "../features/content/lib/keys.js";

const ISO_DAY = /^(\d{4})-(\d{2})-\d{2}$/;
const MONTHS_SHOWN = 12;

// The viewer's calendar day of a moment, as the watch diary writes its days.
export function localDay(instant) {
  const date = new Date(instant);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// A rating and any watches of one title on one day are a single entry.
export function mergeActivity(ratings, watches) {
  const entries = new Map();
  const entryFor = (row, date) => {
    const title = cardKey(itemFromRow(row));
    const key = `${date}|${title}`;
    if (!entries.has(key)) {
      const { media_type, tmdb_id, tmdb_show_id = null, season_number = null, episode_number = null } = row;
      entries.set(key, { id: key, media_type, tmdb_id, tmdb_show_id, season_number, episode_number, date, value: null, watchCount: 0, latest: "" });
    }
    const entry = entries.get(key);
    if (row.created_at > entry.latest) entry.latest = row.created_at;
    return entry;
  };

  for (const row of ratings) entryFor(row, localDay(row.created_at)).value = row.value;
  for (const row of watches) entryFor(row, row.watched_at).watchCount += 1;

  return [...entries.values()].sort((a, b) => b.date.localeCompare(a.date) || b.latest.localeCompare(a.latest));
}

export function activityLabel({ value, watchCount }) {
  if (watchCount === 0) return "Rated";
  const watched = watchCount === 1 ? "Watched" : `Watched ${watchCount} times`;
  return value == null ? watched : `${watched} and rated`;
}

function readToday(today) {
  const match = ISO_DAY.exec(today);
  if (!match) throw new RangeError(`today must be YYYY-MM-DD, got ${today}`);
  const [, year, month] = match;
  return { year, month };
}

// How many of `days` fall in each of the twelve calendar months ending with today's.
export function countByMonth(days, today) {
  const { year, month } = readToday(today);
  return Array.from({ length: MONTHS_SHOWN }, (_, i) => {
    const prefix = localDay(new Date(Number(year), Number(month) - MONTHS_SHOWN + i, 1)).slice(0, 7);
    return { month: prefix, count: days.filter((day) => day.startsWith(prefix)).length };
  });
}

// `today` is "YYYY-MM-DD" on the viewer's calendar.
export function watchStats(watches, today) {
  const { year, month } = readToday(today);

  const titles = new Set(watches.map((row) => `${row.media_type}:${row.tmdb_id}`));
  const countOf = (mediaType) => [...titles].filter((title) => title.startsWith(`${mediaType}:`)).length;
  const countIn = (prefix) => watches.filter((row) => row.watched_at.startsWith(prefix)).length;

  return {
    total: watches.length,
    movieCount: countOf("movie"),
    showCount: countOf("show"),
    rewatchCount: watches.length - titles.size,
    thisMonth: countIn(`${year}-${month}`),
    thisYear: countIn(`${year}-`),
    byMonth: countByMonth(watches.map((row) => row.watched_at), today),
  };
}
