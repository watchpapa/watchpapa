import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { exportRows } from "../../src/export/repo.js";
import {
  inRolledBackTransaction,
  startTestDatabase,
} from "./helpers/database.js";
import { insertUser } from "./helpers/fixtures.js";

// Contract for exportRows(sql, user): one row for everything the user added or set,
// each named by `record`, and nothing that belongs to somebody else.

const ME = "00000000-0000-0000-0000-000000000001";
const FRIEND = "00000000-0000-0000-0000-000000000002";
const STRANGER = "00000000-0000-0000-0000-000000000003";
const USER = { id: ME, email: "me@example.com" };

let database;

before(async () => {
  database = await startTestDatabase({ schemas: ["exportSchema.sql"] });
});

after(async () => {
  await database?.stop();
});

// One of everything for the owner. `tmdbId` tells whose row it is.
async function addEverything(sql, owner, tmdbId) {
  await sql`insert into public.user_rating (profile_id, media_type, tmdb_id, tmdb_show_id, season_number, value)
            values (${owner}, 'season', ${tmdbId}, 1399, 2, 9)`;
  await sql`insert into public.user_rating_history (profile_id, media_type, tmdb_id, value)
            values (${owner}, 'movie', ${tmdbId}, 4)`;
  await sql`insert into public.watch_log (profile_id, media_type, tmdb_id, started_at, watched_at)
            values (${owner}, 'show', ${tmdbId}, '2026-01-02', null)`;
  const [list] = await sql`insert into public.watchlist (profile_id, name)
            values (${owner}, 'Later') returning id`;
  await sql`insert into public.watchlist_item (watchlist_id, media_type, tmdb_id, watched)
            values (${list.id}, 'show', ${tmdbId}, true)`;
  await sql`insert into public.watchlist (profile_id, name) values (${owner}, 'Empty')`;
  await sql`insert into public.user_followed_movies (profile_id, tmdb_id) values (${owner}, ${tmdbId})`;
  await sql`insert into public.user_followed_shows (profile_id, tmdb_id) values (${owner}, ${tmdbId})`;
  await sql`insert into public.profile_favourite (profile_id, position, media_type, tmdb_id)
            values (${owner}, 1, 'movie', ${tmdbId})`;
  await sql`insert into public.stopped_show (profile_id, tmdb_id) values (${owner}, ${tmdbId})`;
  await sql`insert into public.notification_mute (profile_id, media_type, tmdb_id)
            values (${owner}, 'movie', ${tmdbId})`;
  await sql`insert into public.user_subscriptions (profile_id, tier, source) values (${owner}, 'pro', 'code')`;
  const [code] = await sql`insert into public.reward_codes (code, tier)
            values (${`CODE${tmdbId}`}, 'pro') returning id`;
  await sql`insert into public.reward_code_claims (code_id, profile_id) values (${code.id}, ${owner})`;
  await sql`insert into public.tier_reward (profile_id, tier, message) values (${owner}, 'pro', 'thanks')`;
}

function exported(work) {
  return inRolledBackTransaction(database.sql, async (sql) => {
    await insertUser(sql, ME);
    await insertUser(sql, FRIEND);
    await insertUser(sql, STRANGER);
    await addEverything(sql, ME, 111);
    await addEverything(sql, STRANGER, 999);
    await sql`insert into public.user_observe (observer_id, observed_id, status)
              values (${ME}, ${FRIEND}, 'accepted'), (${FRIEND}, ${ME}, 'pending'),
                     (${STRANGER}, ${FRIEND}, 'accepted')`;
    await sql`insert into public.user_block (blocker_id, blocked_id)
              values (${ME}, ${STRANGER}), (${FRIEND}, ${ME})`;
    await sql`insert into public.referrals (referrer_id, referred_id, status)
              values (${ME}, ${FRIEND}, 'rewarded')`;
    return work(await exportRows(sql, USER));
  });
}

const of = (rows, record) => rows.filter((row) => row.record === record);
const account = (rows, title) =>
  of(rows, "account").find((row) => row.title === title)?.detail;

describe("exportRows", () => {
  test("has a row for every kind of thing the user added", async () => {
    await exported((rows) => {
      assert.deepEqual([...new Set(rows.map((row) => row.record))].sort(), [
        "account",
        "blocked",
        "favourite",
        "follow",
        "muted",
        "observer",
        "observing",
        "plan",
        "rating",
        "rating_history",
        "referral_sent",
        "reward_code",
        "stopped_show",
        "tier_reward",
        "watch",
        "watchlist",
      ]);
    });
  });

  test("holds nothing of somebody else's", async () => {
    await exported((rows) => {
      assert.deepEqual(
        rows.filter((row) => String(row.tmdb_id) === "999"),
        [],
      );
      assert.equal(of(rows, "reward_code").length, 1);
      assert.equal(of(rows, "watchlist").length, 2);
    });
  });

  test("lists the account's details, with the address", async () => {
    await exported((rows) => {
      assert.equal(account(rows, "email"), "me@example.com");
      assert.equal(account(rows, "username"), "user_001");
      assert.equal(account(rows, "id"), undefined);
    });
  });

  test("keeps where a season rating belongs", async () => {
    await exported((rows) => {
      const [rating] = of(rows, "rating");

      assert.deepEqual(
        [rating.media_type, String(rating.tmdb_show_id), rating.season_number],
        ["season", "1399", 2],
      );
    });
  });

  test("says that a show is still being watched", async () => {
    await exported((rows) => {
      const [watch] = of(rows, "watch");

      assert.deepEqual(
        [watch.started_on, watch.day, watch.detail],
        ["2026-01-02", null, "still watching"],
      );
    });
  });

  test("includes an empty watchlist", async () => {
    await exported((rows) => {
      const empty = of(rows, "watchlist").find(
        (row) => row.list_name === "Empty",
      );

      assert.equal(empty.tmdb_id, null);
    });
  });

  // Who blocked this user is not theirs to see.
  test("names only the people the user blocked", async () => {
    await exported((rows) => {
      assert.deepEqual(
        of(rows, "blocked").map((row) => row.title),
        ["user_003"],
      );
    });
  });
});
