import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  inRolledBackTransaction,
  startTestDatabase,
} from "./helpers/database.js";
import { insertUser } from "./helpers/fixtures.js";
import { createNotifyRepo } from "../../src/notify/repo.js";

// Contract for migration 052_title_notifications.sql and the queries of the
// notification job:
// - a title is due once a day while somebody follows it, has it on a list, or has watched part of a show
// - its viewers come with their country, services (Pro and above only), switches and diary; muted and closed accounts are left out
// - a notice is sent once, even after its recipient cleared it
// - one that is not due yet is not there for its recipient: not listed, not counted, not deletable
// - recorded offers are forgotten after 30 days unseen

const ME = "00000000-0000-0000-0000-000000000001";
const OTHER = "00000000-0000-0000-0000-000000000002";
const SHOW = { mediaType: "show", tmdbId: 1399 };
const MOVIE = { mediaType: "movie", tmdbId: 603 };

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

function withUsers(work) {
  return inRolledBackTransaction(database.sql, async (sql) => {
    await insertUser(sql, ME, { timeZone: "Europe/Berlin" });
    await insertUser(sql, OTHER);
    return work(sql, createNotifyRepo(sql));
  });
}

async function listIt(sql, { mediaType, tmdbId }) {
  const [list] =
    await sql`insert into public.watchlist (profile_id, name) values (${ME}, 'Weekend') returning id`;
  await sql`insert into public.watchlist_item (watchlist_id, media_type, tmdb_id, added_at) values (${list.id}, ${mediaType}, ${tmdbId}, '2026-03-04T23:30:00Z')`;
}

const draft = (more) => ({
  profileId: ME,
  key: "movie:603:release",
  type: "movie_release",
  ...MOVIE,
  deliverAt: new Date("2026-01-01T07:00:00Z"),
  detail: { kind: "cinema", providerIds: [8] },
  ...more,
});

describe("due titles", () => {
  test("lists follows, lists and watched shows once each, until checked", async () => {
    await withUsers(async (sql, repo) => {
      await sql`insert into public.user_followed_shows (profile_id, tmdb_id) values (${ME}, 1399)`;
      await sql`insert into public.watch_log (profile_id, media_type, tmdb_id, tmdb_show_id, season_number, episode_number) values (${OTHER}, 'episode', 5, 1399, 1, 1)`;
      await sql`insert into public.watch_log (profile_id, media_type, tmdb_id) values (${OTHER}, 'movie', 11)`;
      await listIt(sql, MOVIE);

      assert.deepEqual(await repo.dueTitles("2026-12-09", 10), [MOVIE, SHOW]);

      await repo.markChecked(MOVIE, {
        today: "2026-12-09",
        regions: ["PL", "DE"],
      });
      await repo.postpone(SHOW, "2026-12-09");

      assert.deepEqual(await repo.dueTitles("2026-12-09", 10), []);
      assert.deepEqual(await repo.checkedRegions(MOVIE), ["PL", "DE"]);
      assert.equal((await repo.dueTitles("2026-12-10", 10)).length, 2);
    });
  });
});

describe("viewers of a title", () => {
  test("come with their settings and diary", async () => {
    await withUsers(async (sql, repo) => {
      await sql`update public.profile set setting_region = 'PL', setting_watch_providers = '{8,337}', setting_notify_movies = false where id = ${ME}`;
      await sql`insert into public.user_subscriptions values (${ME}, 'pro')`;
      await listIt(sql, MOVIE);
      await sql`insert into public.watch_log (profile_id, media_type, tmdb_id, watched_at) values (${ME}, 'movie', 603, '2026-02-01')`;

      const [viewer, ...rest] = await repo.viewers(MOVIE);

      assert.equal(rest.length, 0);
      assert.deepEqual(
        { ...viewer, watches: viewer.watches.map((row) => row.watched_at) },
        {
          id: ME,
          timeZone: "Europe/Berlin",
          region: "PL",
          watchRegions: ["PL"],
          providerIds: [8, 337],
          wants: { episodes: true, movies: false, streaming: true },
          followedOn: null,
          list: { name: "Weekend", addedOn: "2026-03-05" },
          watches: ["2026-02-01"],
          ratings: [],
        },
      );
    });
  });

  test("have no services below Pro", async () => {
    await withUsers(async (sql, repo) => {
      await sql`update public.profile set setting_watch_providers = '{8}' where id = ${ME}`;
      await sql`insert into public.user_followed_movies (profile_id, tmdb_id) values (${ME}, 603)`;

      const [viewer] = await repo.viewers(MOVIE);

      assert.deepEqual(viewer.providerIds, []);
    });
  });

  test("leave out muted titles and closed accounts", async () => {
    await withUsers(async (sql, repo) => {
      await sql`insert into public.user_followed_movies (profile_id, tmdb_id) values (${ME}, 603), (${OTHER}, 603)`;
      await sql`insert into public.notification_mute (profile_id, media_type, tmdb_id) values (${ME}, 'movie', 603)`;
      await sql`update public.profile set deleted_at = now() where id = ${OTHER}`;

      assert.deepEqual(await repo.viewers(MOVIE), []);
    });
  });
});

describe("sending", () => {
  test("sends a notice once, also after it was cleared", async () => {
    await withUsers(async (sql, repo) => {
      assert.equal(await repo.send(draft()), true);
      await sql`delete from public.notification`;

      assert.equal(await repo.send(draft()), false);
      assert.equal((await sql`select 1 from public.notification`).length, 0);
    });
  });

  test("keeps the detail as an object", async () => {
    await withUsers(async (sql, repo) => {
      await repo.send(draft());

      const [row] =
        await sql`select detail ->> 'kind' as kind from public.notification`;

      assert.equal(row.kind, "cinema");
    });
  });

  test("hides what is not due from its recipient", async () => {
    await withUsers(async (sql, repo) => {
      await repo.send(draft());
      await repo.send(
        draft({ key: "later", deliverAt: new Date("2999-01-01T00:00:00Z") }),
      );
      await sql`select set_config('request.jwt.claim.sub', ${ME}, true)`;
      await sql`set local role authenticated`;

      const listed = await sql`select * from public.get_notifications()`;
      const [{ count }] =
        await sql`select public.get_unread_notification_count() as count`;
      const filtered =
        await sql`select * from public.get_notifications(30, 0, '{streaming}')`;
      await sql`delete from public.notification`;
      await sql`reset role`;
      const left = await sql`select 1 from public.notification`;

      assert.deepEqual(
        [listed.length, count, filtered.length, left.length],
        [1, 1, 0, 1],
      );
    });
  });
});

describe("recorded offers", () => {
  const offer = (providerId) => ({
    region: "PL",
    providerId,
    offer: "flatrate",
  });

  test("are forgotten after 30 days unseen", async () => {
    await withUsers(async (_sql, repo) => {
      await repo.saveOffers(MOVIE, {
        offers: [offer(8), offer(8), offer(337)],
        today: "2026-10-01",
      });
      await repo.saveOffers(MOVIE, { offers: [offer(8)], today: "2026-10-31" });

      const kept = await repo.knownOffers(MOVIE);
      await repo.saveOffers(MOVIE, { offers: [offer(8)], today: "2026-11-01" });

      assert.equal(kept.length, 2);
      assert.deepEqual(await repo.knownOffers(MOVIE), [offer(8)]);
    });
  });
});

const signIn = async (sql, id) => {
  await sql`select set_config('request.jwt.claim.sub', ${id}, true)`;
  await sql`set local role authenticated`;
};

describe("what a user can reach", () => {
  test("only their own mutes, which are logged", async () => {
    await withUsers(async (sql) => {
      await signIn(sql, ME);
      await sql`insert into public.notification_mute (profile_id, media_type, tmdb_id) values (${ME}, 'movie', 603)`;
      await signIn(sql, OTHER);
      const seen = await sql`select 1 from public.notification_mute`;
      await sql`delete from public.notification_mute`;
      await sql`reset role`;
      const left = await sql`select 1 from public.notification_mute`;
      const logged = await sql`select action from public.audit_events`;

      assert.deepEqual(
        [seen.length, left.length, logged.map((row) => row.action)],
        [0, 1, ["title_muted"]],
      );
    });
  });

  test("no mute in somebody else's name", async () => {
    await withUsers(async (sql) => {
      await signIn(sql, ME);

      await assert.rejects(
        sql`insert into public.notification_mute (profile_id, media_type, tmdb_id) values (${OTHER}, 'movie', 603)`,
        /row-level security/,
      );
    });
  });

  for (const table of ["notification_sent", "title_check", "title_offer"]) {
    test(`nothing of ${table}`, async () => {
      await withUsers(async (sql) => {
        await signIn(sql, ME);

        await assert.rejects(
          sql.unsafe(`select 1 from public.${table}`),
          /permission denied/,
        );
      });
    });
  }

  test("a change of their switches is logged", async () => {
    await withUsers(async (sql) => {
      await sql`update public.profile set setting_notify_streaming = false where id = ${ME}`;

      const logged = await sql`select action from public.audit_events`;

      assert.deepEqual(
        logged.map((row) => row.action),
        ["notification_settings_changed"],
      );
    });
  });
});
