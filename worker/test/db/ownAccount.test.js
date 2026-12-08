import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  inRolledBackTransaction,
  startTestDatabase,
} from "./helpers/database.js";
import { insertUser } from "./helpers/fixtures.js";

// Contract for migration 053_own_account_functions.sql:
// - the limit counts and the login day are the caller's own, or the call is refused
// - can_view_ratings answers for the caller only; asked on somebody's behalf it says no
// - anon and authenticated cannot truncate a table, also one made later

const ME = "00000000-0000-0000-0000-000000000001";
const OTHER = "00000000-0000-0000-0000-000000000002";
const HIDDEN = "00000000-0000-0000-0000-000000000003";

let database;

before(async () => {
  database = await startTestDatabase({
    schemas: ["notifySchema.sql", "ownAccountSchema.sql"],
    migrations: ["053_own_account_functions.sql"],
  });
});

after(async () => {
  await database?.stop();
});

// Runs work as a signed-in user, or as a visitor when userId is null.
function as(userId, work) {
  return inRolledBackTransaction(database.sql, async (sql) => {
    await insertUser(sql, ME);
    await insertUser(sql, OTHER);
    await insertUser(sql, HIDDEN, { isPrivate: true });
    await sql`insert into public.user_followed_shows (profile_id, tmdb_id) values (${ME}, 1399)`;
    await sql`insert into public.referrals (referred_id) values (${ME}), (${OTHER})`;
    await sql`select set_config('request.jwt.claim.sub', ${userId ?? ""}, true)`;
    await sql.unsafe(`set local role ${userId ? "authenticated" : "anon"}`);
    return work(sql);
  });
}

describe("get_limit_status", () => {
  test("counts what the caller follows", async () => {
    await as(ME, async (sql) => {
      const [{ status }] =
        await sql`select public.get_limit_status(${ME}) ->> 'show_follows' as status`;

      assert.equal(status, "1");
    });
  });

  test("refuses another account", async () => {
    await as(OTHER, async (sql) => {
      await assert.rejects(
        sql`select public.get_limit_status(${ME})`,
        /FORBIDDEN/,
      );
    });
  });

  test("is closed to visitors", async () => {
    await as(null, async (sql) => {
      await assert.rejects(
        sql`select public.get_limit_status(${ME})`,
        /permission denied/,
      );
    });
  });
});

describe("can_view_ratings", () => {
  const ask = async (sql, viewer, target) => {
    const [{ allowed }] =
      await sql`select public.can_view_ratings(${viewer}, ${target}) as allowed`;
    return allowed;
  };

  for (const [who, caller, viewer, target, expected] of [
    ["a user about a public account", ME, ME, OTHER, true],
    ["a user about a private account", ME, ME, HIDDEN, false],
    ["a visitor about a public account", null, null, OTHER, true],
    ["a user asking for somebody else", ME, HIDDEN, HIDDEN, false],
    ["a visitor asking for somebody", null, OTHER, OTHER, false],
  ]) {
    test(`answers ${expected} to ${who}`, async () => {
      await as(caller, async (sql) => {
        assert.equal(await ask(sql, viewer, target), expected);
      });
    });
  }
});

describe("record_login_day", () => {
  test("counts a day for the caller's own referral", async () => {
    await as(ME, async (sql) => {
      await sql`select public.record_login_day(${ME})`;
      await sql`reset role`;

      const [{ days }] =
        await sql`select login_day_count as days from public.referrals where referred_id = ${ME}`;
      assert.equal(days, 1);
    });
  });

  test("refuses another account", async () => {
    await as(ME, async (sql) => {
      await assert.rejects(
        sql`select public.record_login_day(${OTHER})`,
        /FORBIDDEN/,
      );
    });
  });
});

describe("table grants", () => {
  const canTruncate = async (sql) => {
    const rows =
      await sql`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and (has_table_privilege('anon', oid, 'truncate') or has_table_privilege('authenticated', oid, 'truncate'))`;
    return rows.map((row) => row.relname);
  };

  test("leave no table that a client role can truncate", async () => {
    assert.deepEqual(await canTruncate(database.sql), []);
  });

  test("give a new table no truncate either", async () => {
    await inRolledBackTransaction(database.sql, async (sql) => {
      await sql`create table public.made_later (id integer)`;

      assert.deepEqual(await canTruncate(sql), []);
    });
  });
});
