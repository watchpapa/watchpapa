/**
 * RLS coverage for stopped_show (migration 054).
 *
 * Same rolled-back-transaction technique as notification_rls.test.js: reads and
 * writes happen inside a transaction as the `authenticated` / `anon` role with a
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

describe("stopped_show RLS", { skip: CREDS_MISSING }, async () => {
  before(async () => {
    adminSupabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const ts = Date.now();

    for (const tag of ["a", "b"]) {
      const { data, error } = await adminSupabase.auth.admin.createUser({
        email: `ss-rls-${tag}-${ts}@example.com`,
        password: `SsRls_${tag}_${ts}!`,
        email_confirm: true,
      });
      if (error) throw new Error(`create test user ${tag}: ${error.message}`);
      users.push(data.user.id);
      await pool.query(
        `INSERT INTO public.profile (id, username, date_of_birth, is_adult, role)
         VALUES ($1, $2, '2000-01-01', false, 0) ON CONFLICT (id) DO NOTHING`,
        [data.user.id, `ssRls${tag}${ts}`],
      );
    }
    await pool.query(`INSERT INTO public.stopped_show (profile_id, tmdb_id) VALUES ($1, 1399)`, [users[0]]);
  });

  after(async () => {
    for (const id of users) {
      await pool.query("DELETE FROM public.profile WHERE id = $1", [id]);
      await adminSupabase.auth.admin.deleteUser(id);
    }
    await pool.end();
  });

  test("a user reads only their own stopped shows", async () => {
    const [mine, theirs] = await Promise.all(
      users.map((id) => asRole(pool, "authenticated", id, (c) => c.query("SELECT 1 FROM public.stopped_show"))),
    );
    assert.deepEqual([mine.rowCount, theirs.rowCount], [1, 0]);
  });

  test("a user cannot write or remove somebody else's", async () => {
    await assert.rejects(
      asRole(pool, "authenticated", users[1], (c) =>
        c.query("INSERT INTO public.stopped_show (profile_id, tmdb_id) VALUES ($1, 1)", [users[0]]),
      ),
      /row-level security/i,
    );
    const removed = await asRole(pool, "authenticated", users[1], (c) => c.query("DELETE FROM public.stopped_show"));
    assert.equal(removed.rowCount, 0);
  });

  test("anon cannot read the table", async () => {
    await assert.rejects(
      asRole(pool, "anon", null, (c) => c.query("SELECT 1 FROM public.stopped_show")),
      /permission denied/i,
    );
  });
});
