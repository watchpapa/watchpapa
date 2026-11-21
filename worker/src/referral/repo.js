// The SQL of the referral code route and nothing else: it decides no rule.
// `sql` is a postgres.js client (or a transaction).

async function findReferrerIdByCode(sql, code) {
  const [referrer] =
    await sql`SELECT id FROM public.profile WHERE referral_code = ${code}`;
  return referrer ? referrer.id : null;
}

async function hasUsedCode(sql, userId) {
  const [existing] =
    await sql`SELECT id FROM public.referrals WHERE referred_id = ${userId}`;
  return Boolean(existing);
}

async function insertReferral(sql, { referrerId, referredId }) {
  await sql`INSERT INTO public.referrals (referrer_id, referred_id) VALUES (${referrerId}, ${referredId})`;
}

// The database function completes the referral only when its tasks are done, otherwise it does nothing.
async function completeReferralIfDone(sql, userId) {
  await sql`SELECT public.check_and_complete_referral(${userId})`;
}

export function createReferralRepo(sql) {
  return {
    findReferrerIdByCode: (code) => findReferrerIdByCode(sql, code),
    hasUsedCode: (userId) => hasUsedCode(sql, userId),
    insertReferral: (referral) => insertReferral(sql, referral),
    completeReferralIfDone: (userId) => completeReferralIfDone(sql, userId),
  };
}
