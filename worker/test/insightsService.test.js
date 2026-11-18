import { describe } from "vitest";

// Contract for getStreaks({ repo, now, userId }) — decided 2026-11-18:
// - returns { current, longest, lastWatchedOn, timeZone }
// - timeZone is the zone that was actually used for the calculation
// - "today" is the calendar date of the instant now() in the user's timezone
// - the timezone comes from repo.getTimeZone(userId)
// - a missing or invalid timezone falls back to DEFAULT_TIME_ZONE, which is "Europe/Berlin" (decision 13: the fallback lives in the service, not in the date core)
// - the dates come from repo.distinctWatchDates(userId) as YYYY-MM-DD text, never as Date objects
// - the streak rules stay in computeStreaks, the service adds none
// - an error from the repo is not caught, it reaches the caller
// - an invalid now() throws a RangeError
// - the service reads nothing from the outside world itself: repo and now are passed in, so the same input gives the same result whatever the machine's timezone

describe.todo("getStreaks");
