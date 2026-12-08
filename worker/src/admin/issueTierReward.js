import { findRecipients, recordRewards, upgradeAll } from "./tierRewardRepo.js";

const MS_PER_DAY = 86_400_000;

const expiryOf = (days, now) =>
  days === null
    ? null
    : new Date(now.getTime() + days * MS_PER_DAY).toISOString();

// Upgrades everyone who would gain and records it, all or nothing. The upgrade
// itself only ever raises a plan. Returns how many users got the reward.
export function issueTierReward(sql, { reward, adminId, batchId, now }) {
  const { tier, days, message, userIds } = reward;
  const expiresAt = expiryOf(days, now);
  return sql.begin(async (tx) => {
    const ids = await findRecipients(tx, { adminId, tier, userIds });
    if (ids.length === 0) {
      return 0;
    }
    await upgradeAll(tx, { ids, tier, days });
    const entry = { batchId, tier, days, expiresAt, message, adminId };
    await recordRewards(tx, { ids, ...entry });
    return ids.length;
  });
}
