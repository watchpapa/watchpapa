// "April 17, 2011", or a dash where there is no date.
export function longDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

// ["3 Nov", "2026"] for a "YYYY-MM-DD" calendar day, which must not shift with the time zone.
export function splitDay(day) {
  const [year, month, date] = day.split("-").map(Number);
  const dayAndMonth = new Date(year, month - 1, date).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return [dayAndMonth, String(year)];
}

// "3 Nov 2026"
export const shortDay = (day) => splitDay(day).join(" ");
