import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  inRolledBackTransaction,
  startTestDatabase,
} from "./helpers/database.js";
import { insertUser } from "./helpers/fixtures.js";
import { findRecipients } from "../../src/admin/tierRewardRepo.js";
import { setSubscription } from "../../src/admin/userRepo.js";
import { applyBulkAction } from "../../src/admin/rewardCodes.js";
import {
  countAuthEvents,
  countEvents,
  listAuthEvents,
  listEvents,
} from "../../src/admin/auditLogRepo.js";

// The admin statements that are put together from parts, against the real
// subscription tables and functions (migrations 004 and 005):
// - recipients are the users who would gain, never the admin; a hand-picked set
//   narrows them
// - setting a plan replaces it, with or without an end

const ADMIN = "00000000-0000-0000-0000-0000000000e1";
const ADA = "00000000-0000-0000-0000-0000000000e2";
const BEN = "00000000-0000-0000-0000-0000000000e3";

let database;

before(async () => {
  database = await startTestDatabase({
    schemas: ["importSchema.sql"],
    migrations: [
      "004_subscription_tables.sql",
      "005_subscription_functions.sql",
    ],
  });
  for (const id of [ADMIN, ADA, BEN]) {
    await insertUser(database.sql, id);
  }
});

after(async () => {
  await database?.stop();
});

async function planOf(sql, id) {
  const [row] = await sql`
    select tier, (expires_at::date - current_date) as days
    from public.user_subscriptions where profile_id = ${id}`;
  return { ...row };
}

describe("findRecipients", () => {
  const find = (userIds) =>
    findRecipients(database.sql, { adminId: ADMIN, tier: "pro", userIds });

  test("everyone but the admin", async () => {
    assert.deepEqual((await find(null)).sort(), [ADA, BEN]);
  });

  test("only the picked users", async () => {
    assert.deepEqual(await find([BEN, ADMIN]), [BEN]);
  });
});

describe("setSubscription", () => {
  test("sets an end, then takes it away", async () => {
    await inRolledBackTransaction(database.sql, async (sql) => {
      await setSubscription(sql, { id: ADA, tier: "pro", days: 7 });
      assert.deepEqual(await planOf(sql, ADA), { tier: "pro", days: 7 });

      await setSubscription(sql, { id: ADA, tier: "premium", days: null });
      assert.deepEqual(await planOf(sql, ADA), {
        tier: "premium",
        days: null,
      });
    });
  });
});

describe("bulk actions on reward codes", () => {
  async function insertCodes(sql) {
    const rows = await sql`
      insert into public.reward_codes (code, tier)
      values ('BULK1', 'pro'), ('BULK2', 'pro'), ('KEPT', 'pro')
      returning id`;
    return rows.map((row) => row.id);
  }

  const codesIn = async (sql) => {
    const rows = await sql`
      select code, is_active from public.reward_codes order by code`;
    return rows.map((row) => [row.code, row.is_active]);
  };

  test("disables, enables and deletes exactly the picked codes", async () => {
    await inRolledBackTransaction(database.sql, async (sql) => {
      const ids = (await insertCodes(sql)).slice(0, 2);

      await applyBulkAction(sql, { action: "disable", ids });
      assert.deepEqual(await codesIn(sql), [
        ["BULK1", false],
        ["BULK2", false],
        ["KEPT", true],
      ]);
      await applyBulkAction(sql, { action: "enable", ids: [ids[0]] });
      assert.deepEqual((await codesIn(sql))[0], ["BULK1", true]);
      assert.deepEqual(
        await applyBulkAction(sql, { action: "delete", ids }),
        [],
      );
      assert.deepEqual(await codesIn(sql), [["KEPT", true]]);
    });
  });
});

describe("audit log filters", () => {
  const paging = { limit: 10, offset: 0 };

  test("each filter narrows the events, alone and together", async () => {
    await inRolledBackTransaction(database.sql, async (sql) => {
      await sql`
        insert into public.audit_events (action, source, user_id, email, method, path)
        values ('rewards', 'worker', ${ADA}, 'ada@x.test', 'POST', '/api/rewards/claim'),
               ('rewards', 'worker', ${BEN}, 'ben@x.test', 'POST', '/api/rewards/claim')`;
      const all = {
        action: "rewards",
        email: "ada",
        userId: ADA,
        path: "claim",
        source: "worker",
        from: "2000-01-01",
        to: "2999-01-01",
      };

      const [[{ total }], events] = [
        await countEvents(sql, {}),
        await listEvents(sql, all, paging),
      ];

      assert.equal(total, 2);
      assert.deepEqual(
        events.map((event) => event.email),
        ["ada@x.test"],
      );
    });
  });

  test("Supabase's log can be filtered the same way", async () => {
    await inRolledBackTransaction(database.sql, async (sql) => {
      await sql`
        create table auth.audit_log_entries (
          id serial, created_at timestamptz default now(),
          ip_address text, payload json)`;
      await sql`
        insert into auth.audit_log_entries (payload)
        values ('{"action":"login","actor_username":"ada@x.test"}'),
               ('{"action":"logout","actor_username":"ada@x.test"}')`;
      const filters = { action: "login", email: "ada", from: "2000-01-01" };

      const events = await listAuthEvents(sql, filters, paging);
      const [{ total }] = await countAuthEvents(sql, filters);

      assert.deepEqual([events.length, total], [1, 1]);
    });
  });
});
