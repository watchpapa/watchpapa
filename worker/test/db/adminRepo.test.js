import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  inRolledBackTransaction,
  startTestDatabase,
} from "./helpers/database.js";
import { insertUser } from "./helpers/fixtures.js";
import { findRecipients } from "../../src/admin/tierRewardRepo.js";
import { setSubscription } from "../../src/admin/userRepo.js";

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
