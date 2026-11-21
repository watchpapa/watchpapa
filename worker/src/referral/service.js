// The rules for using a referral code. It knows nothing about HTTP: it answers with the
// name of an outcome, and the route turns that into a status and a message.

export const OUTCOME = Object.freeze({
  OK: "ok",
  INVALID_FORMAT: "invalid_format",
  NOT_FOUND: "not_found",
  OWN_CODE: "own_code",
  ALREADY_USED: "already_used",
});

const MIN_CODE_LENGTH = 6;
const MAX_CODE_LENGTH = 12;
const CODE_FORMAT = new RegExp(
  `^[A-Z0-9]{${MIN_CODE_LENGTH},${MAX_CODE_LENGTH}}$`,
  "i",
);

// The rules run in this order, and nothing is written before all of them pass.
export async function useReferralCode({ repo, userId, code }) {
  const normalisedCode = code.toUpperCase();
  if (!CODE_FORMAT.test(normalisedCode)) {
    return { outcome: OUTCOME.INVALID_FORMAT };
  }

  const referrerId = await repo.findReferrerIdByCode(normalisedCode);
  if (!referrerId) {
    return { outcome: OUTCOME.NOT_FOUND };
  }
  if (referrerId === userId) {
    return { outcome: OUTCOME.OWN_CODE };
  }
  if (await repo.hasUsedCode(userId)) {
    return { outcome: OUTCOME.ALREADY_USED };
  }

  // The check above can be passed by two requests of one user at the same time; the insert
  // is where the database lets only one of them through.
  const inserted = await repo.insertReferral({
    referrerId,
    referredId: userId,
  });
  if (!inserted) {
    return { outcome: OUTCOME.ALREADY_USED };
  }
  // Completing looks for the row the insert creates, so it has to come second.
  await repo.completeReferralIfDone(userId);
  return { outcome: OUTCOME.OK };
}
