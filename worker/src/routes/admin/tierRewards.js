import { Hono } from "hono";
import { withSql } from "../../db.js";
import { auditLog, setAudit } from "../../audit.js";
import { readJsonBody } from "../../requestBody.js";
import { validateIssueBody } from "../../admin/tierRewardRules.js";
import { issueTierReward } from "../../admin/issueTierReward.js";
import { countEligible, listBatches } from "../../admin/tierRewardRepo.js";
import { PAID_TIER_ERROR, PAID_TIERS } from "../../plans.js";
import { BAD_REQUEST } from "../../httpStatus.js";

// Bulk tier rewards: grant a paid plan to every active user or a hand-picked set
// in one action, with an optional message.

export const tierRewards = new Hono();

// The history table.
tierRewards.get("/", (c) =>
  withSql(c, async (sql) => c.json({ batches: await listBatches(sql) })),
);

// How many would actually be upgraded, for the "All users" confirmation.
tierRewards.get("/eligible-count", async (c) => {
  const tier = c.req.query("tier");
  if (!PAID_TIERS.has(tier)) {
    return c.json({ error: PAID_TIER_ERROR }, BAD_REQUEST);
  }
  return withSql(c, async (sql) => c.json(await countEligible(sql, tier)));
});

async function issue(c, reward) {
  const adminId = c.get("user").id;
  const batchId = crypto.randomUUID();
  const granted = await withSql(c, (sql) =>
    issueTierReward(sql, { reward, adminId, batchId, now: new Date() }),
  );

  const { target, tier, days, userIds } = reward;
  const requested = userIds?.length ?? null;
  const extra = { batchId, granted, target, requested, tier };
  setAudit(c, { extra: { ...extra, durationDays: days } });
  const skipped = requested === null ? null : requested - granted;
  return c.json({ ok: true, batchId, granted, skipped });
}

tierRewards.post(
  "/",
  auditLog("admin_tier_reward", ["tier", "durationDays", "target"]),
  async (c) => {
    const reward = validateIssueBody(await readJsonBody(c));
    return reward.error
      ? c.json({ error: reward.error }, BAD_REQUEST)
      : issue(c, reward);
  },
);
