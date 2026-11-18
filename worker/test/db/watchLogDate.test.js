import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  inRolledBackTransaction,
  startTestDatabase,
} from "./helpers/database.js";

// What a watch_log row gets as its date today, before any trigger exists:
// - a row inserted without a date gets today's date in UTC, whatever the user's timezone
// - so for two users on opposite sides of the world one of them gets the wrong day

const USER_ID = "00000000-0000-0000-0000-000000000001";

let database;

before(async () => {
  database = await startTestDatabase({ migrations: ["038_watch_log.sql"] });
});

after(async () => {
  await database?.stop();
});

async function insertUserWithoutDate(transaction) {
  await transaction`insert into auth.users (id, email) values (${USER_ID}, 'db-test@example.com')`;
  await transaction`insert into public.profile (id, username) values (${USER_ID}, 'db_test_user')`;
  const [row] = await transaction`
    insert into public.watch_log (profile_id, media_type, tmdb_id)
    values (${USER_ID}, 'movie', 1)
    returning watched_at::text as "watchedAt"`;
  return row.watchedAt;
}

describe("watch_log date without a trigger (the current behaviour)", () => {
  test("a row without a date gets today's date in UTC", async () => {
    // given: a user and a log with no date
    // when
    const result = await inRolledBackTransaction(
      database.sql,
      async (transaction) => {
        const insertedDate = await insertUserWithoutDate(transaction);
        const [{ utcToday }] = await transaction`
          select (now() at time zone 'utc')::date::text as "utcToday"`;
        return { insertedDate, utcToday };
      },
    );
    // then
    assert.equal(result.insertedDate, result.utcToday);
  });

  test("so it is the wrong day for one of two users on opposite sides of the world", async () => {
    // given: the same instant seen from UTC+14 and from UTC-11. They can never both be on the
    // UTC date: from 00:00 to 09:59 UTC the first is on the same date and the second one day
    // behind; from 10:00 UTC the first is a day ahead.
    const [{ utcToday, kiritimatiToday, pagoPagoToday }] = await database.sql`
      select
        (now() at time zone 'utc')::date::text as "utcToday",
        (now() at time zone 'Pacific/Kiritimati')::date::text as "kiritimatiToday",
        (now() at time zone 'Pacific/Pago_Pago')::date::text as "pagoPagoToday"`;
    // when / then
    const bothOnTheUtcDate =
      utcToday === kiritimatiToday && utcToday === pagoPagoToday;
    assert.equal(bothOnTheUtcDate, false);
  });
});
