import {
  applyUpgrade,
  findActiveCode,
  hasClaimed,
  insertClaim,
  takeUse,
} from "./repo.js";

export const REFUSAL = Object.freeze({
  UNKNOWN: "unknown",
  USED_UP: "usedUp",
  ALREADY_CLAIMED: "alreadyClaimed",
});

const hasNoUsesLeft = (rewardCode) =>
  rewardCode.max_uses !== null &&
  rewardCode.current_uses >= rewardCode.max_uses;

async function whyNot(sql, rewardCode, profileId) {
  if (!rewardCode) {
    return REFUSAL.UNKNOWN;
  }
  if (hasNoUsesLeft(rewardCode)) {
    return REFUSAL.USED_UP;
  }
  const isRepeat = await hasClaimed(sql, { codeId: rewardCode.id, profileId });
  return isRepeat ? REFUSAL.ALREADY_CLAIMED : null;
}

// Returns { refusal } or what was granted, { tier, durationDays }.
export async function claimRewardCode(sql, { code, profileId }) {
  const rewardCode = await findActiveCode(sql, code);
  const refusal = await whyNot(sql, rewardCode, profileId);
  if (refusal) {
    return { refusal };
  }

  const { id: codeId, tier, duration_days: durationDays } = rewardCode;
  const isGranted = await sql.begin(async (tx) => {
    if (!(await takeUse(tx, codeId))) {
      return false;
    }
    await insertClaim(tx, { codeId, profileId });
    await applyUpgrade(tx, { profileId, tier, durationDays });
    return true;
  });
  return isGranted ? { tier, durationDays } : { refusal: REFUSAL.USED_UP };
}
