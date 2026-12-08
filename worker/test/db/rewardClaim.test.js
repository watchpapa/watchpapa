import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { openConnection, startTestDatabase } from "./helpers/database.js";
import { insertUser } from "./helpers/fixtures.js";
import { claimRewardCode, REFUSAL } from "../../src/rewards/claim.js";

// Claiming a reward code against the real tables (migration 004) and the real
// upgrade function (005):
// - a claim stores the claim, counts the use and upgrades the user's plan
// - a code is never redeemed more often than max_uses, also when two users
//   claim at the same time
// Rows are committed, because two connections must see each other, so every
// test uses its own users and code.

let database;

before(async () => {
  database = await startTestDatabase({
    migrations: [
      "004_subscription_tables.sql",
      "005_subscription_functions.sql",
    ],
  });
});

after(async () => {
  await database?.stop();
});

async function insertCode(code, maxUses) {
  await database.sql`
    insert into public.reward_codes (code, tier, duration_days, max_uses)
    values (${code}, 'pro', 30, ${maxUses})`;
}

async function usageOf(code) {
  const [row] = await database.sql`
    select rc.current_uses as uses,
           (select count(*)::int from public.reward_code_claims c
            where c.code_id = rc.id) as claims
    from public.reward_codes rc where rc.code = ${code}`;
  return { ...row };
}

// Holds both requests after their checks, so both have seen the same count.
function waitingForBoth() {
  let arrived = 0;
  let release;
  const isBothHere = new Promise((resolve) => {
    release = resolve;
  });
  return (connection) =>
    new Proxy(connection, {
      get(target, property) {
        if (property !== "begin") {
          return target[property];
        }
        return async (work) => {
          arrived++;
          if (arrived === 2) {
            release();
          }
          await isBothHere;
          return target.begin(work);
        };
      },
    });
}

describe("claimRewardCode", () => {
  test("stores the claim, counts the use and upgrades the plan", async () => {
    const profileId = "00000000-0000-0000-0000-0000000000c1";
    await insertUser(database.sql, profileId);
    await insertCode("ONCE", 5);

    const outcome = await claimRewardCode(database.sql, {
      code: "ONCE",
      profileId,
    });

    assert.deepEqual(outcome, { tier: "pro", durationDays: 30 });
    assert.deepEqual(await usageOf("ONCE"), { uses: 1, claims: 1 });
    const [plan] = await database.sql`
      select tier from public.user_subscriptions where profile_id = ${profileId}`;
    assert.equal(plan.tier, "pro");
  });

  test("two users claim the last use at the same time: only one gets it", async () => {
    const users = [
      "00000000-0000-0000-0000-0000000000d1",
      "00000000-0000-0000-0000-0000000000d2",
    ];
    for (const id of users) {
      await insertUser(database.sql, id);
    }
    await insertCode("LASTONE", 1);
    const connections = users.map(() => openConnection(database.url));
    const hold = waitingForBoth();
    try {
      const outcomes = await Promise.all(
        users.map((profileId, i) =>
          claimRewardCode(hold(connections[i]), {
            code: "LASTONE",
            profileId,
          }),
        ),
      );

      const refusals = outcomes.map((o) => o.refusal).filter(Boolean);
      assert.deepEqual(refusals, [REFUSAL.USED_UP]);
      assert.deepEqual(await usageOf("LASTONE"), { uses: 1, claims: 1 });
    } finally {
      await Promise.all(connections.map((c) => c.end({ timeout: 2 })));
    }
  });
});
