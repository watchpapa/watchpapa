/**
 * RLS coverage for the notification tables of migration 052.
 *
 * Same rolled-back-transaction technique as tier_reward_rls.test.js: writes
 * happen inside a transaction as the `authenticated` / `anon` role with a
 * synthetic JWT, then ROLLBACK. The two test users are created and removed again.
 *
 * Required env vars (repo-root .env): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL
 */

import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import dotenv from "dotenv";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../.env") });

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL } = process.env;
const CREDS_MISSING =
  !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !DATABASE_URL
    ? "SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and DATABASE_URL must all be set in the repo-root .env"
    : false;

const WORKER_ONLY = ["notification_sent", "title_check", "title_offer"];

async function asRole(pool, role, userId, fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SET LOCAL role = ${role}`);
    if (userId) {
      const claims = client.escapeLiteral(JSON.stringify({ sub: userId, role, aud: role }));
      await client.query(`SET LOCAL "request.jwt.claims" = ${claims}`);
    }
    return await fn(client);
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
}

let adminSupabase;
let pool;
const users = [];

describe("notification tables RLS", { skip: CREDS_MISSING }, async () => {
  before(async () => {
    adminSupabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const ts = Date.now();

    for (const tag of ["a", "b"]) {
      const { data, error } = await adminSupabase.auth.admin.createUser({
        email: `nt-rls-${tag}-${ts}@example.com`,
        password: `NtRls_${tag}_${ts}!`,
        email_confirm: true,
      });
      if (error) throw new Error(`create test user ${tag}: ${error.message}`);
      users.push(data.user.id);
      await pool.query(
        `INSERT INTO public.profile (id, username, date_of_birth, is_adult, role)
         VALUES ($1, $2, '2000-01-01', false, 0) ON CONFLICT (id) DO NOTHING`,
        [data.user.id, `ntRls${tag}${ts}`],
      );
    }
    await pool.query(
      `INSERT INTO public.notification_mute (profile_id, media_type, tmdb_id) VALUES ($1, 'movie', 603)`,
      [users[0]],
    );
    await pool.query(
      `INSERT INTO public.notification (recipient_id, type, deliver_at) VALUES ($1, 'tier_reward', now() + interval '1 day')`,
      [users[0]],
    );
  });

  after(async () => {
    for (const id of users) {
      await pool.query("DELETE FROM public.profile WHERE id = $1", [id]);
      await adminSupabase.auth.admin.deleteUser(id);
    }
    await pool.end();
  });

  test("RLS is enabled on the new tables", async () => {
    const res = await pool.query(
      `SELECT count(*)::int AS secured FROM pg_class
        WHERE relnamespace = 'public'::regnamespace AND relrowsecurity AND relname = ANY ($1)`,
      [["notification_mute", ...WORKER_ONLY]],
    );
    assert.equal(res.rows[0].secured, 4);
  });

  test("a user reads only their own mutes", async () => {
    const [mine, theirs] = await Promise.all(
      users.map((id) => asRole(pool, "authenticated", id, (c) => c.query("SELECT 1 FROM public.notification_mute"))),
    );
    assert.deepEqual([mine.rowCount, theirs.rowCount], [1, 0]);
  });

  test("a user cannot mute for somebody else", async () => {
    await assert.rejects(
      asRole(pool, "authenticated", users[1], (c) =>
        c.query("INSERT INTO public.notification_mute (profile_id, media_type, tmdb_id) VALUES ($1, 'movie', 1)", [users[0]]),
      ),
      /row-level security/i,
    );
  });

  test("a notification that is not due is not there for its recipient", async () => {
    const res = await asRole(pool, "authenticated", users[0], (c) => c.query("SELECT 1 FROM public.notification"));
    assert.equal(res.rowCount, 0);
  });

  for (const table of WORKER_ONLY) {
    for (const role of ["authenticated", "anon"]) {
      test(`${role} cannot read ${table}`, async () => {
        await assert.rejects(
          asRole(pool, role, role === "anon" ? null : users[0], (c) => c.query(`SELECT 1 FROM public.${table}`)),
          /permission denied/i,
        );
      });
    }
  }
});
