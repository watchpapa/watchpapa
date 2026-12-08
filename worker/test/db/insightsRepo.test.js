import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createInsightsRepo } from "../../src/insights/repo.js";
import {
  inRolledBackTransaction,
  startTestDatabase,
} from "./helpers/database.js";
import { insertUser } from "./helpers/fixtures.js";

// Contract for createInsightsRepo(sql) — decided 2026-11-18:
// - getTimeZone(userId) returns the user's profile.timezone, or null when the profile does not exist
// - distinctWatchDates(userId) returns each date the user logged at least once, as YYYY-MM-DD text, never as Date objects, in no particular order
// - several logs on one day count once, and another user's logs are never included
// - a show that was started and not finished has no date yet and is left out (051)
// - getVisibilityFacts(viewerId, profileId) returns { exists, isPrivate, isBlocked }
// - exists is false for an unknown profile, and isPrivate and isBlocked are then false
// - isBlocked is true when either of the two users has blocked the other
// - a soft-deleted profile (delete_account() sets deleted_at and keeps the row) counts as not existing, like in the admin routes; added 2026-11-18 after looking at the live database
// - the repo decides nothing: who may see what is the service's rule

const VIEWER_ID = "00000000-0000-0000-0000-000000000001";
const PROFILE_ID = "00000000-0000-0000-0000-000000000002";
const THIRD_USER_ID = "00000000-0000-0000-0000-000000000003";
const UNKNOWN_ID = "00000000-0000-0000-0000-0000000000ff";

let database;

before(async () => {
  // 038 creates watch_log, 049 adds profile.timezone (and the trigger that fills the date),
  // 051 lets a watch be unfinished.
  database = await startTestDatabase({
    schemas: ["auditSchema.sql"],
    migrations: [
      "038_watch_log.sql",
      "049_profile_timezone.sql",
      "051_watch_log_ranges.sql",
    ],
  });
});

after(async () => {
  await database?.stop();
});

// Each test runs in a transaction that is rolled back, and the repo reads through it.
function withRepo(work) {
  return inRolledBackTransaction(database.sql, (transaction) =>
    work(createInsightsRepo(transaction), transaction),
  );
}

// An explicit past date, so the trigger of migration 049 keeps it as it is.
async function insertWatch(transaction, { userId, date, tmdbId = 1 }) {
  await transaction`
    insert into public.watch_log (profile_id, media_type, tmdb_id, watched_at)
    values (${userId}, 'movie', ${tmdbId}, ${date})`;
}

async function insertBlock(transaction, blockerId, blockedId) {
  await transaction`
    insert into public.user_block (blocker_id, blocked_id)
    values (${blockerId}, ${blockedId})`;
}

describe("createInsightsRepo: getTimeZone", () => {
  test("returns the timezone stored on the profile", async () => {
    // given: a user whose timezone is not the default
    // when
    const timeZone = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID, {
        timeZone: "Pacific/Auckland",
      });
      return repo.getTimeZone(VIEWER_ID);
    });
    // then
    assert.equal(timeZone, "Pacific/Auckland");
  });

  test("returns null when the profile does not exist", async () => {
    // given: no profile at all
    // when
    const timeZone = await withRepo((repo) => repo.getTimeZone(UNKNOWN_ID));
    // then
    assert.equal(timeZone, null);
  });
});

describe("createInsightsRepo: distinctWatchDates", () => {
  test("returns each logged date as YYYY-MM-DD text", async () => {
    // given: two logs on two days
    // when
    const dates = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID);
      await insertWatch(transaction, {
        userId: VIEWER_ID,
        date: "2026-11-03",
        tmdbId: 1,
      });
      await insertWatch(transaction, {
        userId: VIEWER_ID,
        date: "2026-11-05",
        tmdbId: 2,
      });
      return repo.distinctWatchDates(VIEWER_ID);
    });
    // then: strings, so a Date object (or a shifted day) would fail here
    assert.deepEqual([...dates].sort(), ["2026-11-03", "2026-11-05"]);
  });

  test("leaves out a show that was started and not finished", async () => {
    // given: one finished watch and one show still being watched
    // when
    const dates = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID);
      await insertWatch(transaction, {
        userId: VIEWER_ID,
        date: "2026-11-03",
        tmdbId: 1,
      });
      await transaction`
        insert into public.watch_log (profile_id, media_type, tmdb_id, started_at)
        values (${VIEWER_ID}, 'show', 2, '2026-11-05')`;
      return repo.distinctWatchDates(VIEWER_ID);
    });
    // then
    assert.deepEqual(dates, ["2026-11-03"]);
  });

  test("counts several logs on one day once", async () => {
    // given: three logs on the same day (a marathon, or a rewatch)
    // when
    const dates = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID);
      await insertWatch(transaction, {
        userId: VIEWER_ID,
        date: "2026-11-03",
        tmdbId: 1,
      });
      await insertWatch(transaction, {
        userId: VIEWER_ID,
        date: "2026-11-03",
        tmdbId: 2,
      });
      await insertWatch(transaction, {
        userId: VIEWER_ID,
        date: "2026-11-03",
        tmdbId: 2,
      });
      return repo.distinctWatchDates(VIEWER_ID);
    });
    // then
    assert.deepEqual(dates, ["2026-11-03"]);
  });

  test("leaves out the logs of another user", async () => {
    // given: both users watched, on different days
    // when
    const dates = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID);
      await insertUser(transaction, PROFILE_ID);
      await insertWatch(transaction, { userId: VIEWER_ID, date: "2026-11-03" });
      await insertWatch(transaction, {
        userId: PROFILE_ID,
        date: "2026-11-04",
      });
      return repo.distinctWatchDates(VIEWER_ID);
    });
    // then
    assert.deepEqual(dates, ["2026-11-03"]);
  });

  test("returns an empty list for a user without logs", async () => {
    // given: a user who never logged anything
    // when
    const dates = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID);
      return repo.distinctWatchDates(VIEWER_ID);
    });
    // then
    assert.deepEqual(dates, []);
  });
});

describe("createInsightsRepo: getVisibilityFacts", () => {
  test("reports an unknown profile as not existing, with the other facts false", async () => {
    // given: a viewer, and a profile id nobody has
    // when
    const facts = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID);
      return repo.getVisibilityFacts(VIEWER_ID, UNKNOWN_ID);
    });
    // then
    assert.deepEqual(facts, {
      exists: false,
      isPrivate: false,
      isBlocked: false,
    });
  });

  test("reports a public profile that nobody blocked", async () => {
    // given
    // when
    const facts = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID);
      await insertUser(transaction, PROFILE_ID, { isPrivate: false });
      return repo.getVisibilityFacts(VIEWER_ID, PROFILE_ID);
    });
    // then
    assert.deepEqual(facts, {
      exists: true,
      isPrivate: false,
      isBlocked: false,
    });
  });

  test("reports a private profile as private", async () => {
    // given
    // when
    const facts = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID);
      await insertUser(transaction, PROFILE_ID, { isPrivate: true });
      return repo.getVisibilityFacts(VIEWER_ID, PROFILE_ID);
    });
    // then
    assert.deepEqual(facts, {
      exists: true,
      isPrivate: true,
      isBlocked: false,
    });
  });

  test("reports a soft-deleted profile as not existing, even when it is public", async () => {
    // given: an account that was deleted with delete_account(): the row stays, deleted_at is set
    // when
    const facts = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID);
      await insertUser(transaction, PROFILE_ID, { isDeleted: true });
      return repo.getVisibilityFacts(VIEWER_ID, PROFILE_ID);
    });
    // then
    assert.deepEqual(facts, {
      exists: false,
      isPrivate: false,
      isBlocked: false,
    });
  });

  test("reports a block when the viewer blocked the profile", async () => {
    // given
    // when
    const facts = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID);
      await insertUser(transaction, PROFILE_ID);
      await insertBlock(transaction, VIEWER_ID, PROFILE_ID);
      return repo.getVisibilityFacts(VIEWER_ID, PROFILE_ID);
    });
    // then
    assert.equal(facts.isBlocked, true);
  });

  test("reports a block when the profile blocked the viewer", async () => {
    // given
    // when
    const facts = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID);
      await insertUser(transaction, PROFILE_ID);
      await insertBlock(transaction, PROFILE_ID, VIEWER_ID);
      return repo.getVisibilityFacts(VIEWER_ID, PROFILE_ID);
    });
    // then
    assert.equal(facts.isBlocked, true);
  });

  test("ignores a block between the profile and somebody else", async () => {
    // given: the profile blocked a third user, not the viewer
    // when
    const facts = await withRepo(async (repo, transaction) => {
      await insertUser(transaction, VIEWER_ID);
      await insertUser(transaction, PROFILE_ID);
      await insertUser(transaction, THIRD_USER_ID);
      await insertBlock(transaction, PROFILE_ID, THIRD_USER_ID);
      return repo.getVisibilityFacts(VIEWER_ID, PROFILE_ID);
    });
    // then
    assert.equal(facts.isBlocked, false);
  });
});
