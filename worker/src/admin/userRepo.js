// SQL for the admin's view of users. Reads the auth schema, which the Worker's
// database role may do; every route that calls this is admin only.

export function searchUsers(sql, term) {
  const pattern = `%${term}%`;
  return sql`
    SELECT au.id, au.email, au.created_at, p.username, p.role,
           us.tier, us.source, us.is_early_adopter, us.expires_at
    FROM auth.users au
    LEFT JOIN public.profile p ON p.id = au.id
    LEFT JOIN public.user_subscriptions us ON us.profile_id = au.id
    WHERE (au.email ILIKE ${pattern} OR p.username ILIKE ${pattern})
      AND p.deleted_at IS NULL
    ORDER BY au.created_at DESC
    LIMIT 20
  `;
}

export function listStaff(sql) {
  return sql`
    SELECT au.id, au.email, au.created_at, p.username, p.role
    FROM public.profile p
    JOIN auth.users au ON au.id = p.id
    WHERE p.role IN (3, 4) AND p.deleted_at IS NULL
    ORDER BY p.role DESC, au.created_at ASC
  `;
}

export async function userExists(sql, id) {
  const rows =
    await sql`SELECT id FROM public.profile WHERE id = ${id} AND deleted_at IS NULL`;
  return rows.length > 0;
}

export async function setRole(sql, { id, role }) {
  await sql`UPDATE public.profile SET role = ${role}, updated_at = now() WHERE id = ${id}`;
}

export async function grantUpgrade(sql, { id, tier, days }) {
  await sql`SELECT public.apply_tier_upgrade(${id}::uuid, ${tier}, ${days}, 'admin')`;
}

export async function removeSubscription(sql, id) {
  await sql`DELETE FROM public.user_subscriptions WHERE profile_id = ${id}`;
}

// Sets the plan whatever it was before; `days` null means for ever.
export async function setSubscription(sql, { id, tier, days }) {
  const expiresAt =
    days === null
      ? sql`NULL`
      : sql`now() + (${String(days)} || ' days')::interval`;
  await sql`
    INSERT INTO public.user_subscriptions (profile_id, tier, source, expires_at, updated_at)
    VALUES (${id}, ${tier}, 'admin', ${expiresAt}, now())
    ON CONFLICT (profile_id) DO UPDATE
      SET tier = EXCLUDED.tier, source = EXCLUDED.source, expires_at = EXCLUDED.expires_at, updated_at = now()
  `;
}
