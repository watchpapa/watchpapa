import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { todayInZone } from "../../src/time/dates.js";
import {
  inRolledBackTransaction,
  readMigration,
  startTestDatabase,
} from "./helpers/database.js";

// Contract for migration 049_profile_timezone.sql — decided 2026-11-18:
// - profile.timezone is text, not null, default 'Europe/Berlin'; profiles that already exist get the default when the column is added
// - a timezone that is not in pg_timezone_names is rejected, on insert and on update; a real one is accepted (names are matched exactly, "europe/berlin" is not a name)
// - local_date(instant, timezone) returns the calendar date of that instant in that timezone (23:30 UTC on 5 November is 6 November in Auckland)
// - a watch_log row inserted without a date (or with null) gets today's date in the profile's timezone, not the UTC date
// - a row inserted with a date later than today in the profile's timezone is rejected with WATCHED_AT_IN_FUTURE
// - today's local date and any past date are accepted as they are
// - watch_log.watched_at has no column default any more (the trigger fills it), and stays not null
// - the audit trigger of migration 044 is AFTER INSERT, the new trigger is BEFORE INSERT, so the audit row records the final date

const MIGRATION = "049_profile_timezone.sql";
const USER_ID = "00000000-0000-0000-0000-000000000001";

let database;

before(async () => {
  // Only migration 038 is loaded: each test applies 049 itself, inside its own transaction,
  // so profiles that exist before the migration can be tested too.
  database = await startTestDatabase({ migrations: ["038_watch_log.sql"] });
});

after(async () => {
  await database?.stop();
});

// Runs work(transaction) with migration 049 applied, then rolls everything back.
function withMigration(work) {
  return inRolledBackTransaction(database.sql, async (transaction) => {
    await transaction.unsafe(readMigration(MIGRATION));
    return work(transaction);
  });
}

async function createProfile(transaction, timeZone) {
  await transaction`insert into auth.users (id, email) values (${USER_ID}, 'db-test@example.com')`;
  if (timeZone === undefined) {
    await transaction`insert into public.profile (id, username) values (${USER_ID}, 'db_test_user')`;
  } else {
    await transaction`insert into public.profile (id, username, timezone) values (${USER_ID}, 'db_test_user', ${timeZone})`;
  }
}

async function logWatch(transaction, watchedAt) {
  const [row] =
    watchedAt === undefined
      ? await transaction`
          insert into public.watch_log (profile_id, media_type, tmdb_id)
          values (${USER_ID}, 'movie', 1) returning watched_at::text as "watchedAt"`
      : await transaction`
          insert into public.watch_log (profile_id, media_type, tmdb_id, watched_at)
          values (${USER_ID}, 'movie', 1, ${watchedAt}) returning watched_at::text as "watchedAt"`;
  return row.watchedAt;
}

describe("profile.timezone", () => {
  test("is 'Europe/Berlin' for a profile created without one", async () => {
    // given / when
    const timeZone = await withMigration(async (transaction) => {
      await createProfile(transaction);
      const [row] =
        await transaction`select timezone as "timeZone" from public.profile`;
      return row.timeZone;
    });
    // then
    assert.equal(timeZone, "Europe/Berlin");
  });

  test("is 'Europe/Berlin' for a profile that existed before the migration", async () => {
    // given: a profile created before migration 049 is applied
    const timeZone = await inRolledBackTransaction(
      database.sql,
      async (transaction) => {
        await transaction`insert into auth.users (id, email) values (${USER_ID}, 'db-test@example.com')`;
        await transaction`insert into public.profile (id, username) values (${USER_ID}, 'db_test_user')`;
        // when: the migration is applied afterwards
        await transaction.unsafe(readMigration(MIGRATION));
        const [row] =
          await transaction`select timezone as "timeZone" from public.profile`;
        return row.timeZone;
      },
    );
    // then
    assert.equal(timeZone, "Europe/Berlin");
  });

  test("accepts a real timezone name", async () => {
    // given / when
    const timeZone = await withMigration(async (transaction) => {
      await createProfile(transaction, "Pacific/Auckland");
      const [row] =
        await transaction`select timezone as "timeZone" from public.profile`;
      return row.timeZone;
    });
    // then
    assert.equal(timeZone, "Pacific/Auckland");
  });

  for (const name of ["Mars/Phobos", "not a timezone", "", "europe/berlin"]) {
    test(`rejects ${JSON.stringify(name)} on insert`, async () => {
      // given / when
      const call = withMigration((transaction) =>
        createProfile(transaction, name),
      );
      // then
      await assert.rejects(call, /INVALID_TIMEZONE/);
    });
  }

  test("rejects an invalid timezone on update", async () => {
    // given: a profile with a valid timezone
    // when: it is changed to an invalid one
    const call = withMigration(async (transaction) => {
      await createProfile(transaction, "Europe/Berlin");
      await transaction`update public.profile set timezone = 'Mars/Phobos' where id = ${USER_ID}`;
    });
    // then
    await assert.rejects(call, /INVALID_TIMEZONE/);
  });
});

describe("local_date(instant, timezone)", () => {
  const cases = [
    ["2026-11-05T23:30:00Z", "Pacific/Auckland", "2026-11-06"],
    ["2026-11-05T23:30:00Z", "Europe/Berlin", "2026-11-06"],
    ["2026-11-05T23:30:00Z", "America/Los_Angeles", "2026-11-05"],
    ["2026-11-06T03:00:00Z", "America/Los_Angeles", "2026-11-05"],
    ["2026-11-05T23:30:00Z", "UTC", "2026-11-05"],
    ["2026-03-29T00:30:00Z", "Europe/Berlin", "2026-03-29"],
    ["2026-10-25T23:30:00Z", "Europe/Berlin", "2026-10-26"],
  ];

  for (const [instant, timeZone, expected] of cases) {
    test(`${instant} in ${timeZone} is ${expected}`, async () => {
      // given / when
      const date = await withMigration(async (transaction) => {
        const [row] = await transaction`
          select public.local_date(${instant}::timestamptz, ${timeZone})::text as "localDate"`;
        return row.localDate;
      });
      // then
      assert.equal(date, expected);
    });
  }

  test("agrees with the JavaScript date core (todayInZone) for every case", async () => {
    // given: the same instants and timezones as above
    // when
    const fromDatabase = await withMigration(async (transaction) => {
      const dates = [];
      for (const [instant, timeZone] of cases) {
        const [row] = await transaction`
          select public.local_date(${instant}::timestamptz, ${timeZone})::text as "localDate"`;
        dates.push(row.localDate);
      }
      return dates;
    });
    const fromJavaScript = cases.map(([instant, timeZone]) =>
      todayInZone(new Date(instant), timeZone),
    );
    // then
    assert.deepEqual(fromDatabase, fromJavaScript);
  });
});

describe("watch_log date trigger", () => {
  // Two zones that are never on the same date at any instant: UTC+14 and UTC-11.
  for (const timeZone of ["Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
    for (const [description, watchedAt] of [
      ["without a date", undefined],
      ["with a null date", null],
    ]) {
      test(`a row ${description} gets today's date in ${timeZone}`, async () => {
        // given: a user in that timezone
        // when: a log is inserted (the date is read before and after, in case midnight passes)
        const beforeInsert = todayInZone(new Date(), timeZone);
        const inserted = await withMigration(async (transaction) => {
          await createProfile(transaction, timeZone);
          return logWatch(transaction, watchedAt);
        });
        const afterInsert = todayInZone(new Date(), timeZone);
        // then
        assert.ok(
          [beforeInsert, afterInsert].includes(inserted),
          `${inserted} is not today in ${timeZone} (${beforeInsert})`,
        );
      });
    }
  }

  test("keeps an explicit date in the past", async () => {
    // given / when
    const inserted = await withMigration(async (transaction) => {
      await createProfile(transaction, "Europe/Berlin");
      return logWatch(transaction, "2026-01-15");
    });
    // then
    assert.equal(inserted, "2026-01-15");
  });

  test("accepts today's date in the user's timezone", async () => {
    // given: a user at UTC+14, where today can already be tomorrow in UTC
    // when
    const accepted = await withMigration(async (transaction) => {
      await createProfile(transaction, "Pacific/Kiritimati");
      const [{ localToday }] = await transaction`
        select public.local_date(now(), 'Pacific/Kiritimati')::text as "localToday"`;
      return { localToday, inserted: await logWatch(transaction, localToday) };
    });
    // then
    assert.equal(accepted.inserted, accepted.localToday);
  });

  for (const timeZone of ["Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
    test(`rejects the day after today in ${timeZone} with WATCHED_AT_IN_FUTURE`, async () => {
      // given: a user in that timezone
      // when: a log is inserted for tomorrow, where tomorrow is counted in the user's timezone
      const call = withMigration(async (transaction) => {
        await createProfile(transaction, timeZone);
        const [{ tomorrow }] = await transaction`
          select (public.local_date(now(), ${timeZone}) + 1)::text as "tomorrow"`;
        await logWatch(transaction, tomorrow);
      });
      // then
      await assert.rejects(call, /WATCHED_AT_IN_FUTURE/);
    });
  }

  test("has no column default on watched_at any more, and keeps not null", async () => {
    // given / when
    const column = await withMigration(async (transaction) => {
      const [row] = await transaction`
        select column_default as "columnDefault", is_nullable as "isNullable"
        from information_schema.columns
        where table_schema = 'public' and table_name = 'watch_log' and column_name = 'watched_at'`;
      return row;
    });
    // then
    assert.equal(column.columnDefault, null);
    assert.equal(column.isNullable, "NO");
  });
});
