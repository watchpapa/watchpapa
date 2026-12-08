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
  // A watch with no date belongs to no day.
  for (const row of watches) if (row.watched_at) entryFor(row, row.watched_at).watchCount += 1;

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
  // Watches with no date count in the totals only.
  const days = watches.map((row) => row.watched_at).filter(Boolean);
  const countIn = (prefix) => days.filter((day) => day.startsWith(prefix)).length;

  return {
    total: watches.length,
    movieCount: countOf("movie"),
    showCount: countOf("show"),
    seasonCount: countOf("season"),
    episodeCount: countOf("episode"),
    rewatchCount: watches.length - titles.size,
    thisMonth: countIn(`${year}-${month}`),
    thisYear: countIn(`${year}-`),
    byMonth: countByMonth(days, today),
  };
}

// UTC, so that no clock change can make two neighbouring days look further apart.
function nextDay(day) {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date + 1)).toISOString().slice(0, 10);
}

// Runs of two or more days in a row with a watch, newest first.
export function streakRuns(days, today) {
  readToday(today);
  const past = [...new Set(days)].filter((day) => day <= today).sort();

  const runs = [];
  for (const day of past) {
    const run = runs.at(-1);
    if (run && nextDay(run.end) === day) {
      run.end = day;
      run.length += 1;
    } else {
      runs.push({ start: day, end: day, length: 1 });
    }
  }

  return runs
    .filter((run) => run.length > 1)
    .map((run) => ({ ...run, isCurrent: run.end === today || nextDay(run.end) === today }))
    .reverse();
}

// One row for each day of a newest-first list, with its place in a streak.
export function groupByDay(entries, runs) {
  const days = [];
  for (const entry of entries) {
    if (days.at(-1)?.date !== entry.date) {
      const streak = runs.find((run) => entry.date >= run.start && entry.date <= run.end) ?? null;
      days.push({
        date: entry.date,
        entries: [],
        streak,
        isNewestOfStreak: streak?.end === entry.date,
        isStartOfStreak: streak?.start === entry.date,
      });
    }
    days.at(-1).entries.push(entry);
  }
  return days;
}
