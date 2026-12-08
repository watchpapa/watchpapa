// SQL for reward codes and their claims. `profileId` is always the signed-in user.

export async function findActiveCode(sql, code) {
  const [rewardCode] = await sql`
    SELECT id, tier, duration_days, max_uses, current_uses
    FROM public.reward_codes
    WHERE code = ${code} AND is_active = true
      AND (expires_at IS NULL OR expires_at > now())
  `;
  return rewardCode;
}

export async function hasClaimed(sql, { codeId, profileId }) {
  const [claim] = await sql`
    SELECT id FROM public.reward_code_claims
    WHERE code_id = ${codeId} AND profile_id = ${profileId}
  `;
  return Boolean(claim);
}

export async function insertClaim(sql, { codeId, profileId }) {
  await sql`INSERT INTO public.reward_code_claims (code_id, profile_id) VALUES (${codeId}, ${profileId})`;
}

export async function countUse(sql, codeId) {
  await sql`UPDATE public.reward_codes SET current_uses = current_uses + 1 WHERE id = ${codeId}`;
}

export async function applyUpgrade(sql, { profileId, tier, durationDays }) {
  await sql`SELECT public.apply_tier_upgrade(${profileId}, ${tier}, ${durationDays}, 'reward_code')`;
}
