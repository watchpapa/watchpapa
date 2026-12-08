// SQL for bulk tier rewards.
//
// UUID lists travel as one comma-joined string and are rebuilt with
// string_to_array(...)::uuid[], because the driver cannot bind an array (see
// db.js). The ids are validated UUIDs or come from the database, so none holds a
// comma.

export function listBatches(sql) {
  return sql`
    SELECT tr.batch_id, tr.tier, tr.duration_days, tr.message, tr.granted_by,
           gb.username AS granted_by_username,
           MIN(tr.created_at)              AS created_at,
           COUNT(*)::int                   AS recipients,
           COUNT(tr.acknowledged_at)::int  AS acknowledged
    FROM public.tier_reward tr
    LEFT JOIN public.profile gb ON gb.id = tr.granted_by
    GROUP BY tr.batch_id, tr.tier, tr.duration_days, tr.message, tr.granted_by, gb.username
    ORDER BY MIN(tr.created_at) DESC
    LIMIT 50
  `;
}

export async function countEligible(sql, tier) {
  const [row] = await sql`
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (
        WHERE public._tier_rank(public.get_effective_tier(p.id)) < public._tier_rank(${tier})
      )::int AS eligible
    FROM public.profile p
    WHERE p.deleted_at IS NULL
  `;
  return row;
}

// Active users who would gain from `tier`, never the admin; `userIds` null means
// everyone.
export async function findRecipients(sql, { adminId, tier, userIds }) {
  const onlySelected = userIds
    ? sql`AND p.id = ANY(string_to_array(${userIds.join(",")}, ',')::uuid[])`
    : sql``;
  const rows = await sql`
    SELECT p.id FROM public.profile p
    WHERE p.deleted_at IS NULL
      AND p.id <> ${adminId}::uuid
      ${onlySelected}
      AND public._tier_rank(public.get_effective_tier(p.id)) < public._tier_rank(${tier})
  `;
  return rows.map((row) => row.id);
}

export async function upgradeAll(sql, { ids, tier, days }) {
  await sql`
    SELECT public.apply_tier_upgrade(t.id, ${tier}, ${days}, 'admin')
    FROM unnest(string_to_array(${ids.join(",")}, ',')::uuid[]) AS t(id)
  `;
}

// The ledger the app reads for its one-time popup; a trigger on the table adds
// the notification-bell entries.
export async function recordRewards(sql, { ids, ...reward }) {
  const { batchId, tier, days, expiresAt, message, adminId } = reward;
  await sql`
    INSERT INTO public.tier_reward
      (profile_id, batch_id, tier, duration_days, expires_at, message, granted_by)
    SELECT t.id, ${batchId}::uuid, ${tier}, ${days}, ${expiresAt}, ${message}, ${adminId}::uuid
    FROM unnest(string_to_array(${ids.join(",")}, ',')::uuid[]) AS t(id)
  `;
}
