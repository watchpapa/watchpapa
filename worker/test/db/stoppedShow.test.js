import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  inRolledBackTransaction,
  startTestDatabase,
} from "./helpers/database.js";
import { insertUser } from "./helpers/fixtures.js";
import { createNotifyRepo } from "../../src/notify/repo.js";

// Contract for migration 054_stopped_show.sql:
// - a user keeps their own list of shows they stopped watching, and sees no other
// - logging a watch of such a show takes it off the list; rating it does not
// - the notification job says nothing about a stopped show to the one who stopped it

const ME = "00000000-0000-0000-0000-000000000001";
const OTHER = "00000000-0000-0000-0000-000000000002";
const SHOW = { mediaType: "show", tmdbId: 1399 };

let database;

before(async () => {
  database = await startTestDatabase({
    schemas: ["auditSchema.sql", "notifySchema.sql"],
    migrations: [
      "038_watch_log.sql",
      "049_profile_timezone.sql",
      "051_watch_log_ranges.sql",
      "052_title_notifications.sql",
      "054_stopped_show.sql",
    ],
  });
});

after(async () => {
  await database?.stop();
});

function withStoppedShow(work) {
  return inRolledBackTransaction(database.sql, async (sql) => {
    await insertUser(sql, ME);
    await insertUser(sql, OTHER);
    await sql`insert into public.user_followed_shows (profile_id, tmdb_id) values (${ME}, 1399), (${OTHER}, 1399)`;
    await sql`insert into public.stopped_show (profile_id, tmdb_id) values (${ME}, 1399)`;
    return work(sql);
  });
}

async function signIn(sql, userId) {
  await sql`select set_config('request.jwt.claim.sub', ${userId}, true)`;
  await sql`set local role authenticated`;
}

const stopped = async (sql) =>
  (await sql`select 1 from public.stopped_show`).length;

const logEpisode = (sql) =>
  sql`insert into public.watch_log (profile_id, media_type, tmdb_id, tmdb_show_id, season_number, episode_number) values (${ME}, 'episode', 5, 1399, 1, 1)`;

describe("the list of stopped shows", () => {
  test("is its owner's alone", async () => {
    await withStoppedShow(async (sql) => {
      await signIn(sql, OTHER);

      assert.equal(await stopped(sql), 0);
    });
  });

  test("cannot be written for somebody else", async () => {
    await withStoppedShow(async (sql) => {
      await signIn(sql, OTHER);

      await assert.rejects(
        sql`insert into public.stopped_show (profile_id, tmdb_id) values (${ME}, 1)`,
        /row-level security/,
      );
    });
  });

  test("loses a show when an episode of it is logged", async () => {
    await withStoppedShow(async (sql) => {
      // Supabase gives signed-in users this; the throwaway database does not.
      await sql`grant select, insert on public.watch_log to authenticated`;
      await signIn(sql, ME);

      await logEpisode(sql);

      assert.equal(await stopped(sql), 0);
    });
  });

  test("loses a show when the show itself is logged", async () => {
    await withStoppedShow(async (sql) => {
      await sql`insert into public.watch_log (profile_id, media_type, tmdb_id) values (${ME}, 'show', 1399)`;

      assert.equal(await stopped(sql), 0);
    });
  });

  test("is untouched by a movie with the same number", async () => {
    await withStoppedShow(async (sql) => {
      await sql`insert into public.watch_log (profile_id, media_type, tmdb_id) values (${ME}, 'movie', 1399)`;

      assert.equal(await stopped(sql), 1);
    });
  });

  test("keeps a show that is only rated", async () => {
    await withStoppedShow(async (sql) => {
      await sql`insert into public.user_rating (profile_id, value, media_type, tmdb_id) values (${ME}, 3, 'show', 1399)`;

      assert.equal(await stopped(sql), 1);
    });
  });
});

describe("notifications about a stopped show", () => {
  test("go to others who follow it, not to who stopped", async () => {
    await withStoppedShow(async (sql) => {
      const viewers = await createNotifyRepo(sql).viewers(SHOW);

      assert.deepEqual(
        viewers.map((viewer) => viewer.id),
        [OTHER],
      );
    });
  });
});
