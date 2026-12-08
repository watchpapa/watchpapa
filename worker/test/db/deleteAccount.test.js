import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  inRolledBackTransaction,
  startTestDatabase,
} from "./helpers/database.js";
import { insertUser } from "./helpers/fixtures.js";

// Contract for migration 055_delete_account_needs_sign_in.sql:
// - delete_account() closes the caller's account only if the caller's session began
//   with a sign-in in the last 10 minutes; otherwise SIGN_IN_AGAIN and nothing changes
// - signed_in_recently() says whether it would
// - visitors can run neither

const ME = "00000000-0000-0000-0000-000000000001";
const OTHER = "00000000-0000-0000-0000-000000000002";
const SESSION = "00000000-0000-0000-0000-00000000000a";

let database;

before(async () => {
  database = await startTestDatabase({
    schemas: ["deletionSchema.sql"],
    migrations: ["055_delete_account_needs_sign_in.sql"],
  });
});

after(async () => {
  await database?.stop();
});

// Runs work as ME (or as a visitor), with a session that began `minutesAgo`.
function withSession(
  { minutesAgo = 0, sessionUser = ME, claims, isVisitor = false },
  work,
) {
  return inRolledBackTransaction(database.sql, async (sql) => {
    await insertUser(sql, ME);
    await insertUser(sql, OTHER);
    await sql`insert into public.user_followed_shows (profile_id, tmdb_id) values (${ME}, 1399)`;
    await sql`
      insert into auth.sessions (id, user_id, created_at)
      values (${SESSION}, ${sessionUser}, now() - make_interval(mins => ${minutesAgo}))`;
    const token = claims ?? { session_id: SESSION };
    await sql`select set_config('request.jwt.claim.sub', ${isVisitor ? "" : ME}, true),
                     set_config('request.jwt.claims', ${JSON.stringify(token)}, true)`;
    await sql.unsafe(`set local role ${isVisitor ? "anon" : "authenticated"}`);
    return work(sql);
  });
}

// What is left of ME, read with the test's own rights.
async function stateOfMe(sql) {
  await sql`reset role`;
  const [state] = await sql`
    select p.deleted_at is not null as "isClosed",
           (select count(*)::int from public.user_followed_shows f where f.profile_id = p.id) as follows
    from public.profile p where p.id = ${ME}`;
  return state;
}

const REFUSED = [
  ["a session older than 10 minutes", { minutesAgo: 11 }],
  ["a token that names no session", { claims: {} }],
  ["somebody else's session", { sessionUser: OTHER }],
];

describe("delete_account", () => {
  test("closes the account right after a sign-in", async () => {
    await withSession({ minutesAgo: 9 }, async (sql) => {
      await sql`select public.delete_account()`;

      assert.deepEqual(await stateOfMe(sql), { isClosed: true, follows: 0 });
    });
  });

  for (const [given, session] of REFUSED) {
    test(`refuses ${given}`, async () => {
      await withSession(session, async (sql) => {
        await assert.rejects(
          sql.savepoint((inner) => inner`select public.delete_account()`),
          /SIGN_IN_AGAIN/,
        );

        assert.deepEqual(await stateOfMe(sql), { isClosed: false, follows: 1 });
      });
    });
  }

  test("is closed to visitors", async () => {
    await withSession({ isVisitor: true }, async (sql) => {
      await assert.rejects(
        sql`select public.delete_account()`,
        /permission denied/,
      );
    });
  });
});

describe("signed_in_recently", () => {
  const ask = async (sql) => {
    const [{ answer }] =
      await sql`select public.signed_in_recently() as answer`;
    return answer;
  };

  test("says yes right after a sign-in", async () => {
    await withSession({}, async (sql) => {
      assert.equal(await ask(sql), true);
    });
  });

  test("says no for an older session", async () => {
    await withSession({ minutesAgo: 11 }, async (sql) => {
      assert.equal(await ask(sql), false);
    });
  });

  test("is closed to visitors", async () => {
    await withSession({ isVisitor: true }, async (sql) => {
      await assert.rejects(ask(sql), /permission denied/);
    });
  });
});
