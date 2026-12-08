// SQL for managing reward codes. Admin only.

const status = (sql) => sql`
  CASE
    WHEN is_active = false THEN 'inactive'
    WHEN expires_at IS NOT NULL AND expires_at <= now() THEN 'expired'
    WHEN max_uses IS NOT NULL AND current_uses >= max_uses THEN 'depleted'
    ELSE 'active'
  END AS status
`;

function whereStatus(sql, filter) {
  switch (filter) {
    case "active":
      return sql`WHERE is_active = true AND (expires_at IS NULL OR expires_at > now()) AND (max_uses IS NULL OR current_uses < max_uses)`;
    case "expired":
      return sql`WHERE expires_at IS NOT NULL AND expires_at <= now()`;
    case "depleted":
      return sql`WHERE max_uses IS NOT NULL AND current_uses >= max_uses`;
    case "inactive":
      return sql`WHERE is_active = false`;
    default:
      return sql``;
  }
}

export function listCodes(sql, { filter, limit, offset }) {
  return sql`
    SELECT id, code, tier, duration_days, max_uses, current_uses, expires_at, is_active, created_at, ${status(sql)}
    FROM public.reward_codes ${whereStatus(sql, filter)}
    ORDER BY created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;
}

export function countCodes(sql, filter) {
  return sql`SELECT COUNT(*)::int AS total FROM public.reward_codes ${whereStatus(sql, filter)}`;
}

export function exportCodes(sql, filter) {
  return sql`
    SELECT code, tier, duration_days, max_uses, current_uses, expires_at, is_active, ${status(sql)}, created_at
    FROM public.reward_codes ${whereStatus(sql, filter)}
    ORDER BY created_at DESC
  `;
}

// The new row, or undefined when the code is taken.
export async function insertCode(sql, { code, ...limits }) {
  const { tier, durationDays, maxUses, expiresAt } = limits;
  const [row] = await sql`
    INSERT INTO public.reward_codes (code, tier, duration_days, max_uses, expires_at)
    VALUES (${code}, ${tier}, ${durationDays ?? null}, ${maxUses ?? null}, ${expiresAt ?? null})
    ON CONFLICT (code) DO NOTHING
    RETURNING id, code, tier, duration_days, max_uses, expires_at, is_active, created_at
  `;
  return row;
}

export async function updateCode(sql, id, changes) {
  const { tier, durationDays, maxUses, expiresAt, isActive } = changes;
  await sql`
    UPDATE public.reward_codes
    SET tier = ${tier}, duration_days = ${durationDays ?? null}, max_uses = ${maxUses ?? null},
        expires_at = ${expiresAt ?? null}, is_active = ${isActive}
    WHERE id = ${id}
  `;
}

export async function isCodeTaken(sql, code) {
  const rows =
    await sql`SELECT id FROM public.reward_codes WHERE code = ${code}`;
  return rows.length > 0;
}

export async function codeExists(sql, id) {
  const rows = await sql`SELECT id FROM public.reward_codes WHERE id = ${id}`;
  return rows.length > 0;
}

export async function setActive(sql, id, isActive) {
  await sql`UPDATE public.reward_codes SET is_active = ${isActive} WHERE id = ${id}`;
}

export function listClaims(sql, id) {
  return sql`
    SELECT rcc.profile_id, p.username, rcc.claimed_at
    FROM public.reward_code_claims rcc
    JOIN public.profile p ON p.id = rcc.profile_id
    WHERE rcc.code_id = ${id}
    ORDER BY rcc.claimed_at DESC
  `;
}

export async function countClaims(sql, id) {
  const [row] =
    await sql`SELECT COUNT(*)::int AS total FROM public.reward_code_claims WHERE code_id = ${id}`;
  return row.total;
}

export async function deleteCode(sql, id) {
  await sql`DELETE FROM public.reward_codes WHERE id = ${id}`;
}

export async function setActiveMany(sql, ids, isActive) {
  await sql`UPDATE public.reward_codes SET is_active = ${isActive} WHERE id IN ${sql(ids)}`;
}

export async function findClaimedCodes(sql, ids) {
  const rows = await sql`
    SELECT rc.code FROM public.reward_codes rc
    WHERE rc.id IN ${sql(ids)}
      AND EXISTS (SELECT 1 FROM public.reward_code_claims rcc WHERE rcc.code_id = rc.id)
  `;
  return rows.map((row) => row.code);
}

export async function deleteMany(sql, ids) {
  await sql`DELETE FROM public.reward_codes WHERE id IN ${sql(ids)}`;
}
