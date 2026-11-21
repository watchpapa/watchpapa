import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { startTestDatabase } from "./helpers/database.js";

// What the database does when one user uses a referral code twice at the same time
// (Phase 6, race check, 2026-11-21). The route used to check "already used" with a SELECT and
// insert with a second statement, with nothing locking in between. These tests use those two
// statements as they were BEFORE the race fix (the route now inserts with ON CONFLICT DO NOTHING,
// see referralRepo.test.js) and the real table of migration 004, so they keep showing why:
// - the unique constraint on referred_id keeps the data correct: one row, whatever happens
// - when two requests both pass the check, the second plain insert fails with the Postgres error
//   code 23505 (unique_violation), which is what the route used to turn into a 500
// Each test commits its rows (two connections must see each other), so every test uses
// its own users; the database is thrown away at the end.

const UNIQUE_VIOLATION = "23505";

let database;

before(async () => {
  database = await startTestDatabase({
    migrations: ["004_subscription_tables.sql"],
  });
});

after(async () => {
  await database?.stop();
});

// One connection per request, with the same settings as the Worker (src/db.js).
function openConnection() {
  return postgres(database.url, {
    max: 1,
    fetch_types: false,
    prepare: false,
  });
}

async function insertUser(id) {
  await database.sql`insert into auth.users (id, email) values (${id}, ${`${id}@example.com`})`;
  await database.sql`insert into public.profile (id, username) values (${id}, ${`user_${id.slice(-3)}`})`;
}

// The two statements of the route, as they are today.
function findReferral(connection, userId) {
  return connection`SELECT id FROM public.referrals WHERE referred_id = ${userId}`;
}

function insertReferral(connection, referrerId, userId) {
  return connection`INSERT INTO public.referrals (referrer_id, referred_id) VALUES (${referrerId}, ${userId})`;
}

async function countReferrals(userId) {
  const [row] = await database.sql`
    select count(*)::int as total from public.referrals where referred_id = ${userId}`;
  return row.total;
}

describe("referrals: using a code twice at the same time", () => {
  test("two inserts at once: one succeeds, one is a unique violation, one row stays", async () => {
    // given: one user and two different referrers
    const userId = "00000000-0000-0000-0000-0000000000a1";
    const firstReferrer = "00000000-0000-0000-0000-0000000000a2";
    const secondReferrer = "00000000-0000-0000-0000-0000000000a3";
    for (const id of [userId, firstReferrer, secondReferrer]) {
      await insertUser(id);
    }
    const [first, second] = [openConnection(), openConnection()];
    try {
      // when
      const outcomes = await Promise.allSettled([
        insertReferral(first, firstReferrer, userId),
        insertReferral(second, secondReferrer, userId),
      ]);
      // then
      const failed = outcomes.filter(
        (outcome) => outcome.status === "rejected",
      );
      assert.equal(outcomes.length - failed.length, 1);
      assert.equal(failed.length, 1);
      assert.equal(failed[0].reason.code, UNIQUE_VIOLATION);
      assert.equal(await countReferrals(userId), 1);
    } finally {
      await Promise.all([
        first.end({ timeout: 2 }),
        second.end({ timeout: 2 }),
      ]);
    }
  });

  test("both requests pass the 'already used' check, then the second insert fails", async () => {
    // given: the interleaving that the missing lock allows
    const userId = "00000000-0000-0000-0000-0000000000b1";
    const firstReferrer = "00000000-0000-0000-0000-0000000000b2";
    const secondReferrer = "00000000-0000-0000-0000-0000000000b3";
    for (const id of [userId, firstReferrer, secondReferrer]) {
      await insertUser(id);
    }
    const [first, second] = [openConnection(), openConnection()];
    try {
      // when: both look first, and only then both insert
      const seenByFirst = await findReferral(first, userId);
      const seenBySecond = await findReferral(second, userId);
      await insertReferral(first, firstReferrer, userId);
      const secondInsert = await insertReferral(
        second,
        secondReferrer,
        userId,
      ).then(
        () => null,
        (error) => error,
      );
      // then: the check let both through, the database stopped the second
      assert.equal(seenByFirst.length, 0);
      assert.equal(seenBySecond.length, 0);
      assert.equal(secondInsert.code, UNIQUE_VIOLATION);
      assert.equal(await countReferrals(userId), 1);
    } finally {
      await Promise.all([
        first.end({ timeout: 2 }),
        second.end({ timeout: 2 }),
      ]);
    }
  });
});
