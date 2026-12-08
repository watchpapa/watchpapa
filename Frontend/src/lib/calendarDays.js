// The Releases Radar's date arithmetic. All dates are local calendar days.

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

export function buildCalendarDays(year, month) {
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);
  const startDow = (firstDay.getDay() + 6) % 7;
  const days = [];

  for (let i = 0; i < startDow; i++) days.push(null);
  for (let d = 1; d <= lastDay.getDate(); d++) {
    days.push(new Date(year, month - 1, d));
  }
  const remainder = 7 - (days.length % 7);
  if (remainder < 7) for (let i = 0; i < remainder; i++) days.push(null);

  return days;
}

export function toDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// Split a buildCalendarDays() array into Mon–Sun rows. Every row holds at least
// one real date (the builder only pads partial edge weeks, never whole ones).
export function toWeeks(days) {
  const out = [];
  for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7));
  return out;
}

// The true Mon–Sun dates for a calendar row, filling in the null pad slots with
// their real (adjacent-month) dates so the week always shows seven days.
export function weekRowDates(row) {
  const firstIdx = row.findIndex(Boolean);
  const firstDate = row[firstIdx];
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(firstDate);
    d.setDate(firstDate.getDate() + (i - firstIdx));
    return d;
  });
}

// Index of the week row containing `date`, or 0 if it isn't in this month.
export function weekIndexOf(year, month, date) {
  const key = toDateKey(date);
  const idx = toWeeks(buildCalendarDays(year, month)).findIndex((w) =>
    w.some((d) => d && toDateKey(d) === key),
  );
  return idx < 0 ? 0 : idx;
}

// Collapse multiple episodes from the same show+season into a single "Season X" row.
export function collapseEntries(entries) {
  const seasonMap = new Map();
  const order = [];

  for (const entry of entries) {
    if (entry.type === "episode" && entry.seasonNumber != null) {
      const key = `${entry.showId}-${entry.seasonNumber}`;
      if (!seasonMap.has(key)) {
        seasonMap.set(key, { representative: entry, count: 0 });
        order.push({ kind: "season", key });
      }
      seasonMap.get(key).count++;
    } else {
      order.push({ kind: "raw", entry });
    }
  }

  return order.map(({ kind, key, entry }) => {
    if (kind === "raw") return entry;
    const { representative, count } = seasonMap.get(key);
    if (count === 1) return representative; // single episode — keep as-is
    return {
      type: "season_group",
      showId: representative.showId,
      showName: representative.showName,
      seasonNumber: representative.seasonNumber,
      count,
    };
  });
}
