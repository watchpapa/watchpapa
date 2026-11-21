import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { createReferralRepo } from "../../src/referral/repo.js";
import { startTestDatabase } from "./helpers/database.js";

// Contract for createReferralRepo(sql).insertReferral({ referrerId, referredId }) — decided
// 2026-11-21 (Phase 6, step 6, the race fix):
// - it answers true when it inserted the referral, and false when the user already had one
// - a user who already had one is not an error: no exception, the first referral is kept
// - when two requests of one user arrive at the same time, exactly one gets true and the other false
// - it decides nothing else: whether the user may use a code is the service's rule
// Each test commits its rows (two connections must see each other), so every test uses its
// own users; the database is thrown away at the end. The real migration 004 gives the table
// with UNIQUE (referred_id), which the live database has too (checked 2026-11-21).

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

async function insertUsers(...ids) {
  for (const id of ids) {
    await database.sql`insert into auth.users (id, email) values (${id}, ${`${id}@example.com`})`;
    await database.sql`insert into public.profile (id, username) values (${id}, ${`user_${id.slice(-3)}`})`;
  }
}

async function referrersOf(userId) {
  const rows = await database.sql`
    select referrer_id from public.referrals where referred_id = ${userId}`;
  return rows.map((row) => row.referrer_id);
}

describe("createReferralRepo: insertReferral", () => {
  test("answers true and stores the referral for a user who had none", async () => {
    // given
    const userId = "00000000-0000-0000-0000-0000000000c1";
    const referrerId = "00000000-0000-0000-0000-0000000000c2";
    await insertUsers(userId, referrerId);
    const connection = openConnection();
    try {
      // when
      const inserted = await createReferralRepo(connection).insertReferral({
        referrerId,
        referredId: userId,
      });
      // then
      assert.equal(inserted, true);
      assert.deepEqual(await referrersOf(userId), [referrerId]);
    } finally {
      await connection.end({ timeout: 2 });
    }
  });

  test("answers false, without an error, when the user already had a referral, and keeps the first", async () => {
    // given: a first referral exists
    const userId = "00000000-0000-0000-0000-0000000000d1";
    const firstReferrer = "00000000-0000-0000-0000-0000000000d2";
    const secondReferrer = "00000000-0000-0000-0000-0000000000d3";
    await insertUsers(userId, firstReferrer, secondReferrer);
    const connection = openConnection();
    try {
      const repo = createReferralRepo(connection);
      await repo.insertReferral({
        referrerId: firstReferrer,
        referredId: userId,
      });
      // when
      const inserted = await repo.insertReferral({
        referrerId: secondReferrer,
        referredId: userId,
      });
      // then
      assert.equal(inserted, false);
      assert.deepEqual(await referrersOf(userId), [firstReferrer]);
    } finally {
      await connection.end({ timeout: 2 });
    }
  });

  test("two requests at the same time: one gets true, the other false, one row stays", async () => {
    // given: one user, two referrers, two connections
    const userId = "00000000-0000-0000-0000-0000000000e1";
    const firstReferrer = "00000000-0000-0000-0000-0000000000e2";
    const secondReferrer = "00000000-0000-0000-0000-0000000000e3";
    await insertUsers(userId, firstReferrer, secondReferrer);
    const [first, second] = [openConnection(), openConnection()];
    try {
      // when
      const outcomes = await Promise.allSettled([
        createReferralRepo(first).insertReferral({
          referrerId: firstReferrer,
          referredId: userId,
        }),
        createReferralRepo(second).insertReferral({
          referrerId: secondReferrer,
          referredId: userId,
        }),
      ]);
      // then: nobody gets an error, and exactly one insert happened
      assert.deepEqual(
        outcomes.map((outcome) => outcome.status),
        ["fulfilled", "fulfilled"],
      );
      const answers = outcomes.map((outcome) => outcome.value).sort();
      assert.deepEqual(answers, [false, true]);
      assert.equal((await referrersOf(userId)).length, 1);
    } finally {
      await Promise.all([
        first.end({ timeout: 2 }),
        second.end({ timeout: 2 }),
      ]);
    }
  });
});
