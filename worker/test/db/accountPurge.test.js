import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  inRolledBackTransaction,
  startTestDatabase,
} from "./helpers/database.js";
import { insertUser } from "./helpers/fixtures.js";

// Migration 050 against a real Postgres. Inside one transaction now() stands still, so
// "closed 29 days and an hour ago" is exact.

const GONE = "00000000-0000-0000-0000-0000000000a1";
const STAYS = "00000000-0000-0000-0000-0000000000a2";
const OTHER = "00000000-0000-0000-0000-0000000000a3";

let database;

before(async () => {
  database = await startTestDatabase({
    schemas: ["importSchema.sql", "purgeSchema.sql"],
    migrations: [
      "004_subscription_tables.sql",
      "014_announcements.sql",
      "015_announcements_archive_tracking.sql",
      "050_purge_deleted_accounts.sql",
    ],
  });
  for (const id of [GONE, STAYS, OTHER]) {
    await insertUser(database.sql, id);
  }
});

after(async () => {
  await database?.stop();
});

const inTransaction = (work) => inRolledBackTransaction(database.sql, work);

const close = (sql, id, { days = 29, hours = 1 } = {}) => sql`
  update public.profile
  set deleted_at = now() - make_interval(days => ${days}, hours => ${hours})
  where id = ${id}`;

async function purge(sql) {
  const [{ purged }] =
    await sql`select public.purge_deleted_accounts() as purged`;
  return purged;
}

const accounts = async (sql) => {
  const rows = await sql`
    select u.id from auth.users u join public.profile p using (id) order by u.id`;
  return rows.map((row) => row.id);
};

// Contract: purge_deleted_accounts() erases every account closed more than 29 days
// ago and says how many. Newer and open accounts are left alone.
describe("purge_deleted_accounts", () => {
  test("erases an account closed more than 29 days ago, with its ratings", () =>
    inTransaction(async (sql) => {
      await sql`
        insert into public.user_rating (profile_id, media_type, tmdb_id, value)
        values (${GONE}, 'movie', 603, 8), (${STAYS}, 'movie', 603, 9)`;
      await close(sql, GONE);

      assert.equal(await purge(sql), 1);

      assert.deepEqual(await accounts(sql), [STAYS, OTHER]);
      const ratings = await sql`select profile_id from public.user_rating`;
      assert.deepEqual(
        ratings.map((row) => row.profile_id),
        [STAYS],
      );
    }));

  test("keeps an account closed a little under 29 days ago", () =>
    inTransaction(async (sql) => {
      await close(sql, GONE, { days: 28, hours: 23 });

      assert.equal(await purge(sql), 0);
      assert.deepEqual(await accounts(sql), [GONE, STAYS, OTHER]);
    }));

  test("removes the activity log by and about the account, and no other", () =>
    inTransaction(async (sql) => {
      await sql`
        insert into public.audit_events (action, method, path, user_id, target_user_id)
        values ('by', 'POST', '/a', ${GONE}, null),
               ('about', 'POST', '/b', ${OTHER}, ${GONE}),
               ('unrelated', 'POST', '/c', ${OTHER}, ${STAYS})`;
      await close(sql, GONE);

      await purge(sql);

      const events = await sql`select action from public.audit_events`;
      assert.deepEqual(
        events.map((event) => event.action),
        ["unrelated"],
      );
    }));

  // The follow triggers log an unfollow even during the purge.
  test("removes what is logged while the account's rows are deleted", () =>
    inTransaction(async (sql) => {
      await sql.unsafe(`
        create function public.log_removal() returns trigger language plpgsql as $$
        begin
          insert into public.audit_events (action, method, path, user_id)
          values ('removal', 'DELETE', '/d', old.profile_id);
          return old;
        end $$;
        create trigger log_removal after delete on public.user_rating
          for each row execute function public.log_removal();`);
      await sql`
        insert into public.user_rating (profile_id, media_type, tmdb_id, value)
        values (${GONE}, 'movie', 603, 8)`;
      await close(sql, GONE);

      await purge(sql);

      assert.equal((await sql`select 1 from public.audit_events`).length, 0);
    }));

  test("removes the account's entries from the sign-in log", () =>
    inTransaction(async (sql) => {
      await sql`
        insert into auth.audit_log_entries (payload)
        values (json_build_object('actor_id', ${GONE}::text)),
               (json_build_object('traits', json_build_object('user_id', ${GONE}::text))),
               (json_build_object('actor_id', ${STAYS}::text))`;
      await close(sql, GONE);

      await purge(sql);

      const entries =
        await sql`select payload->>'actor_id' as actor from auth.audit_log_entries`;
      assert.deepEqual(
        entries.map((entry) => entry.actor),
        [STAYS],
      );
    }));

  test("keeps a rewarded invite without saying who was invited", () =>
    inTransaction(async (sql) => {
      await sql`
        insert into public.referrals (referrer_id, referred_id, status)
        values (${STAYS}, ${GONE}, 'rewarded')`;
      await close(sql, GONE);

      await purge(sql);

      const invites =
        await sql`select referrer_id, referred_id from public.referrals`;
      assert.deepEqual(
        invites.map((invite) => ({ ...invite })),
        [{ referrer_id: STAYS, referred_id: null }],
      );
    }));

  test("removes an invite that never earned a reward", () =>
    inTransaction(async (sql) => {
      await sql`
        insert into public.referrals (referrer_id, referred_id, status)
        values (${STAYS}, ${GONE}, 'pending')`;
      await close(sql, GONE);

      await purge(sql);

      assert.equal((await sql`select 1 from public.referrals`).length, 0);
    }));

  test("keeps announcements the account wrote or archived, without the name", () =>
    inTransaction(async (sql) => {
      await sql`
        insert into public.announcements (title, body, author_id, archived_by)
        values ('News', 'Body', ${GONE}, ${GONE})`;
      await close(sql, GONE);

      await purge(sql);

      const [post] =
        await sql`select title, author_id, archived_by from public.announcements`;
      assert.deepEqual(
        { ...post },
        { title: "News", author_id: null, archived_by: null },
      );
    }));

  test("deletes with the audit triggers switched off", () =>
    inTransaction(async (sql) => {
      await sql.unsafe(`
        create table public.seen (skip text);
        create function public.note_skip() returns trigger language plpgsql as $$
        begin
          insert into public.seen values (current_setting('watchpapa.audit_skip', true));
          return old;
        end $$;
        create trigger note_skip after delete on public.profile
          for each row execute function public.note_skip();`);
      await close(sql, GONE);

      await purge(sql);

      assert.equal((await sql`select skip from public.seen`)[0].skip, "1");
    }));
});

// Contract: only the scheduled job runs the purge, once a day.
describe("who runs the purge", () => {
  for (const role of ["anon", "authenticated", "service_role"]) {
    test(`${role} may not call it`, async () => {
      await assert.rejects(
        inTransaction(async (sql) => {
          await sql.unsafe(`set local role ${role}`);
          await purge(sql);
        }),
        /permission denied/,
      );
    });
  }

  test("a user is refused even if the grant comes back", async () => {
    await assert.rejects(
      inTransaction(async (sql) => {
        await sql`grant execute on function public.purge_deleted_accounts() to authenticated`;
        await sql`set local role authenticated`;
        await purge(sql);
      }),
      /not callable by users/,
    );
  });

  test("a daily job calls it", () =>
    inTransaction(async (sql) => {
      await close(sql, GONE);
      const [job] = await sql`
        select schedule, command from cron.job where jobname = 'purge-deleted-accounts'`;

      await sql.unsafe(job.command);

      assert.match(job.schedule, /^\d+ \d+ \* \* \*$/);
      assert.deepEqual(await accounts(sql), [STAYS, OTHER]);
    }));
});

// Contract: a signed-in user can see and delete the photos in their own folder of
// the avatars bucket. Without the read access a delete removes nothing.
describe("uploaded photos", () => {
  test("a user reaches their own folder and no other", () =>
    inTransaction(async (sql) => {
      await sql`
        insert into storage.objects (bucket_id, name)
        values ('avatars', ${`${GONE}/old.jpg`}), ('avatars', ${`${STAYS}/theirs.jpg`})`;
      await sql`select set_config('request.jwt.claim.sub', ${GONE}, true)`;
      await sql`set local role authenticated`;

      const removed = await sql`delete from storage.objects returning name`;
      await sql`reset role`;
      const left = await sql`select name from storage.objects`;

      assert.deepEqual(
        removed.map((row) => row.name),
        [`${GONE}/old.jpg`],
      );
      assert.deepEqual(
        left.map((row) => row.name),
        [`${STAYS}/theirs.jpg`],
      );
    }));
});
