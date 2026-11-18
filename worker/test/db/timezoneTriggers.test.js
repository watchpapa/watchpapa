import { describe } from "node:test";

// Contract for migration 049_profile_timezone.sql — decided 2026-11-18:
// - profile.timezone is text, not null, default 'Europe/Berlin'; profiles that already exist get the default when the column is added
// - a timezone that is not in pg_timezone_names is rejected, on insert and on update; a real one is accepted (names are matched exactly, "europe/berlin" is not a name)
// - local_date(instant, timezone) returns the calendar date of that instant in that timezone (23:30 UTC on 5 November is 6 November in Auckland)
// - a watch_log row inserted without a date (or with null) gets today's date in the profile's timezone, not the UTC date
// - a row inserted with a date later than today in the profile's timezone is rejected with WATCHED_AT_IN_FUTURE
// - today's local date and any past date are accepted as they are
// - watch_log.watched_at has no column default any more (the trigger fills it), and stays not null
// - the audit trigger of migration 044 is AFTER INSERT, the new trigger is BEFORE INSERT, so the audit row records the final date

describe.todo("profile timezone and the watch_log date trigger");
