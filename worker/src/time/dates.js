// Splits a `YYYY-MM-DD` string into [year, month, day] as numbers.
// Only call it with a string that is known to match that shape.
function parseDateStr(dateStr) {
  return dateStr.split("-").map(Number);
}

// A calendar date as a moment in time: midnight UTC of that day, in milliseconds, moved by
// `dayOffset` whole days. UTC has no clock changes, so every day is exactly 24 hours.
// The month goes in as 0-11 because Date.UTC counts months from 0 (people count from 1).
// Only call it with a string that isValidDateStr accepts.
function utcTimeOf(dateStr, dayOffset = 0) {
  const [year, month, day] = parseDateStr(dateStr);
  return Date.UTC(year, month - 1, day + dayOffset);
}

// Number of days in a month; `month` is 1-12.
// Example: daysInMonth(2028, 2) returns 29.
// How it works:
// - the Date constructor counts months from 0 (0 = January, 11 = December)
// - so passing `month` as it is (2 for February) makes JavaScript read it as the NEXT month (March)
// - day 0 of a month is the day before its 1st, so it is the last day of the month before it
// - that is the month we asked for: day 0 of March 2028 is 29 February 2028, so the answer is 29
// - for December, 12 rolls over to January of the next year, and its day 0 is 31 December
function daysInMonth(year, month) {
  const dayBeforeTheFirst = 0;
  return new Date(year, month, dayBeforeTheFirst).getDate();
}

// The first year the date core supports. JavaScript's Date reads the years 0 to 99 as 1900 to 1999
// (new Date(50, 0, 1) is 1 January 1950), so "0050-01-01" would silently turn into another date.
// Rejecting those years is cheaper than working around them, and nobody logs a watch before 1900.
// The last year, 9999, comes from the 4-digit format.
const MIN_YEAR = 1900;

// A valid date string is `YYYY-MM-DD`: a 4-digit year (1900 or later), a 2-digit month and a
// 2-digit day, and the day must exist in the calendar (2026-02-28 yes, 2026-02-30 no).
export function isValidDateStr(dateStr) {
  if (typeof dateStr !== "string") {
    return false;
  }
  const dateFormat = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateFormat.test(dateStr)) {
    return false;
  }

  const [year, month, day] = parseDateStr(dateStr);

  if (year < MIN_YEAR) {
    return false;
  }

  const monthsInYear = 12;
  if (month < 1 || month > monthsInYear) {
    return false;
  }

  if (day < 1 || day > daysInMonth(year, month)) {
    return false;
  }

  return true;
}

export function addDays(dateStr, daysToAdd) {
  if (!isValidDateStr(dateStr)) {
    throw new RangeError("Invalid date string");
  }

  if (!Number.isInteger(daysToAdd)) {
    throw new RangeError("daysToAdd must be an integer");
  }

  const utcTime = utcTimeOf(dateStr, daysToAdd);

  // toISOString() gives "2026-11-05T00:00:00.000Z"; the first 10 characters are the date.
  const dateStrLength = "YYYY-MM-DD".length;
  return new Date(utcTime).toISOString().slice(0, dateStrLength);
}

export function daysBetween(startDateStr, endDateStr) {
  if (!isValidDateStr(startDateStr) || !isValidDateStr(endDateStr)) {
    throw new RangeError("Invalid date string");
  }

  const millisecondsPerDay = 86_400_000;
  const differenceInMilliseconds =
    utcTimeOf(endDateStr) - utcTimeOf(startDateStr);

  return differenceInMilliseconds / millisecondsPerDay;
}

export function isValidTimeZone(name) {
  if (typeof name !== "string") {
    return false;
  }
  try {
    // The result is thrown away on purpose: the constructor throws a RangeError for a timezone
    // name it does not know, and that is all this function wants to find out. `undefined` is the
    // locale (the machine's default); the timezone is the `timeZone` option.
    Intl.DateTimeFormat(undefined, { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

export function todayInZone(now, timeZone) {
  if (!(now instanceof Date) || isNaN(now)) {
    throw new RangeError("Invalid date");
  }
  if (!isValidTimeZone(timeZone)) {
    throw new RangeError("Invalid time zone");
  }

  const options = {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  };
  // "en-CA" is chosen for its date format: year-month-day with Latin digits and hyphens, which is
  // the YYYY-MM-DD this module uses. Other locales put the day first or use other digits.
  const formatter = new Intl.DateTimeFormat("en-CA", options);
  const parts = formatter.formatToParts(now);

  const partOf = (type) => parts.find((part) => part.type === type).value;

  return `${partOf("year")}-${partOf("month")}-${partOf("day")}`;
}
