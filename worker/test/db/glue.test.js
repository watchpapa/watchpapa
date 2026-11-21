import { after, before, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { loadStreaksFromDatabase } from "../../src/insights/loadStreaks.js";
import { useReferralCodeFromDatabase } from "../../src/referral/useCode.js";
import { OUTCOME } from "../../src/referral/service.js";
import { startTestDatabase } from "./helpers/database.js";

// The two "glue" functions that join a request's database connection, the repo and the service:
// loadStreaksFromDatabase (streaks route) and useReferralCodeFromDatabase (referral route).
// They have no logic of their own, so the only way to test them is to run the real chain:
// real withSql, real repo, real SQL, real service, on a throwaway Postgres (decided 2026-11-21).
// Contract:
// - loadStreaksFromDatabase(c, { viewerId, profileId }) answers the streaks of the profile for the viewer,
//   or null when the viewer may not see them; the viewer and the profile must not be mixed up
// - useReferralCodeFromDatabase(c, { userId, code }) answers { outcome } for the user who uses the code
// - both close their connection through c.executionCtx.waitUntil (that is withSql's job; the test checks that it is used)
// The context is a plain object: withSql only reads c.env.HYPERDRIVE.connectionString and calls
// c.executionCtx.waitUntil. The clock is fixed with mock.timers, because the streaks glue uses the real one.
// check_and_complete_referral is a STUB here (it only records the user it was called for): the real function
// and the reward triggers are database logic from migrations 005/008, outside what the glue does.
// Each test commits its rows, so every test uses its own users; the database is thrown away at the end.

const FIXED_NOW = new Date("2025-03-12T12:00:00Z");

let database;

before(async () => {
  database = await startTestDatabase({
    migrations: [
      "038_watch_log.sql",
      "049_profile_timezone.sql",
      "004_subscription_tables.sql",
    ],
  });
  await database.sql`create table public.completion_calls (user_id uuid not null)`;
  await database.sql`
    create function public.check_and_complete_referral(p_referred_id uuid) returns void
    language sql as 'insert into public.completion_calls (user_id) values (p_referred_id)'`;
});

after(async () => {
  await database?.stop();
});

// A request context for the glue, and the list of promises it was asked to wait for.
function makeContext() {
  const closing = [];
  const c = {
    env: { HYPERDRIVE: { connectionString: database.url } },
    executionCtx: { waitUntil: (promise) => closing.push(promise) },
  };
  return { c, closing };
}

async function insertUser(id, { isPrivate = false, referralCode = null } = {}) {
  await database.sql`insert into auth.users (id, email) values (${id}, ${`${id}@example.com`})`;
  await database.sql`
    insert into public.profile (id, username, is_private, referral_code)
    values (${id}, ${`user_${id.slice(-3)}`}, ${isPrivate}, ${referralCode})`;
}

// An explicit date in the past, so the trigger of migration 049 keeps it as it is.
async function insertWatches(userId, dates) {
  for (const date of dates) {
    await database.sql`
      insert into public.watch_log (profile_id, media_type, tmdb_id, watched_at)
      values (${userId}, 'movie', 1, ${date})`;
  }
}

// Runs work with the clock fixed, and always gives the real clock back.
async function atFixedNow(work) {
  mock.timers.enable({ apis: ["Date"], now: FIXED_NOW });
  try {
    return await work();
  } finally {
    mock.timers.reset();
  }
}

describe("loadStreaksFromDatabase", () => {
  const VIEWER_ID = "00000000-0000-0000-0000-000000000a01";
  const PRIVATE_ID = "00000000-0000-0000-0000-000000000a02";
  const PUBLIC_ID = "00000000-0000-0000-0000-000000000a03";

  before(async () => {
    await insertUser(VIEWER_ID);
    await insertUser(PRIVATE_ID, { isPrivate: true });
    await insertUser(PUBLIC_ID);
    await insertWatches(VIEWER_ID, ["2025-03-01"]);
    await insertWatches(PRIVATE_ID, ["2025-03-11", "2025-03-12"]);
    await insertWatches(PUBLIC_ID, ["2025-03-10", "2025-03-11", "2025-03-12"]);
  });

  test("answers the streaks of the user's own profile", async () => {
    // given: the viewer looks at their own profile, with one old watch
    const { c } = makeContext();
    // when
    const streaks = await atFixedNow(() =>
      loadStreaksFromDatabase(c, { viewerId: VIEWER_ID, profileId: VIEWER_ID }),
    );
    // then: the last watch was 11 days before the fixed "today", so no current streak
    assert.deepEqual(streaks, {
      current: 0,
      longest: 1,
      lastWatchedOn: "2025-03-01",
      timeZone: "Europe/Berlin",
    });
  });

  test("answers the streaks of another user's public profile, not the viewer's own", async () => {
    // given
    const { c } = makeContext();
    // when
    const streaks = await atFixedNow(() =>
      loadStreaksFromDatabase(c, { viewerId: VIEWER_ID, profileId: PUBLIC_ID }),
    );
    // then
    assert.deepEqual(streaks, {
      current: 3,
      longest: 3,
      lastWatchedOn: "2025-03-12",
      timeZone: "Europe/Berlin",
    });
  });

  test("answers null for another user's private profile", async () => {
    // given: the private profile has a streak, the viewer is not the owner
    const { c } = makeContext();
    // when
    const streaks = await atFixedNow(() =>
      loadStreaksFromDatabase(c, {
        viewerId: VIEWER_ID,
        profileId: PRIVATE_ID,
      }),
    );
    // then
    assert.equal(streaks, null);
  });

  test("hands the connection to waitUntil to be closed", async () => {
    // given
    const { c, closing } = makeContext();
    // when
    await atFixedNow(() =>
      loadStreaksFromDatabase(c, { viewerId: VIEWER_ID, profileId: VIEWER_ID }),
    );
    // then: exactly one promise, and it finishes without an error
    assert.equal(closing.length, 1);
    await closing[0];
  });
});

describe("useReferralCodeFromDatabase", () => {
  async function referrersOf(userId) {
    const rows = await database.sql`
      select referrer_id from public.referrals where referred_id = ${userId}`;
    return rows.map((row) => row.referrer_id);
  }

  async function completionsFor(userId) {
    const rows = await database.sql`
      select user_id from public.completion_calls where user_id = ${userId}`;
    return rows.length;
  }

  test("inserts the referral of the user and completes it, for a valid code", async () => {
    // given
    const referrerId = "00000000-0000-0000-0000-000000000b01";
    const userId = "00000000-0000-0000-0000-000000000b02";
    await insertUser(referrerId, { referralCode: "GLUE0001" });
    await insertUser(userId);
    const { c } = makeContext();
    // when
    const result = await useReferralCodeFromDatabase(c, {
      userId,
      code: "glue0001",
    });
    // then: the lower-case code was accepted, the row belongs to the user, and the completion ran for them
    assert.deepEqual(result, { outcome: OUTCOME.OK });
    assert.deepEqual(await referrersOf(userId), [referrerId]);
    assert.equal(await completionsFor(userId), 1);
  });

  test("answers NOT_FOUND and inserts nothing for a code nobody has", async () => {
    // given
    const userId = "00000000-0000-0000-0000-000000000c01";
    await insertUser(userId);
    const { c } = makeContext();
    // when
    const result = await useReferralCodeFromDatabase(c, {
      userId,
      code: "NOBODY99",
    });
    // then
    assert.deepEqual(result, { outcome: OUTCOME.NOT_FOUND });
    assert.deepEqual(await referrersOf(userId), []);
    assert.equal(await completionsFor(userId), 0);
  });

  test("answers ALREADY_USED for a user who has a referral, and keeps the first", async () => {
    // given: the user already used the code of the first referrer
    const firstReferrer = "00000000-0000-0000-0000-000000000d01";
    const secondReferrer = "00000000-0000-0000-0000-000000000d02";
    const userId = "00000000-0000-0000-0000-000000000d03";
    await insertUser(firstReferrer, { referralCode: "GLUED001" });
    await insertUser(secondReferrer, { referralCode: "GLUED002" });
    await insertUser(userId);
    await database.sql`
      insert into public.referrals (referrer_id, referred_id) values (${firstReferrer}, ${userId})`;
    const { c } = makeContext();
    // when: they try the code of the second referrer
    const result = await useReferralCodeFromDatabase(c, {
      userId,
      code: "GLUED002",
    });
    // then
    assert.deepEqual(result, { outcome: OUTCOME.ALREADY_USED });
    assert.deepEqual(await referrersOf(userId), [firstReferrer]);
  });

  test("hands the connection to waitUntil to be closed", async () => {
    // given
    const userId = "00000000-0000-0000-0000-000000000e01";
    await insertUser(userId);
    const { c, closing } = makeContext();
    // when
    await useReferralCodeFromDatabase(c, { userId, code: "NOBODY99" });
    // then
    assert.equal(closing.length, 1);
    await closing[0];
  });
});
