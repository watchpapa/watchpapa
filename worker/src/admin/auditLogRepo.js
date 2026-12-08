// SQL for the two logs an admin can read: our own audit_events and Supabase
// Auth's log, which we only ever read.

const contains = (text) => `%${text}%`;

// One condition per filter that was asked for, joined with AND.
function where(sql, conditions, filters) {
  return Object.entries(conditions)
    .filter(([name]) => filters[name])
    .reduce(
      (clause, [name, condition], index) =>
        index === 0
          ? sql`WHERE ${condition(filters[name])}`
          : sql`${clause} AND ${condition(filters[name])}`,
      sql``,
    );
}

// The order of the keys is the order of the conditions.
const eventConditions = (sql) => ({
  action: (action) => sql`ae.action = ${action}`,
  email: (email) =>
    sql`(ae.email ILIKE ${contains(email)} OR p.username ILIKE ${contains(email)})`,
  userId: (id) =>
    sql`(ae.user_id = ${id}::uuid OR ae.target_user_id = ${id}::uuid)`,
  targetUserId: (id) => sql`ae.target_user_id = ${id}::uuid`,
  path: (path) => sql`ae.path ILIKE ${contains(path)}`,
  source: (source) => sql`ae.source = ${source}`,
  from: (from) => sql`ae.created_at >= ${from}`,
  to: (to) => sql`ae.created_at <= ${to}`,
});

const authConditions = (sql) => ({
  action: (action) => sql`(a.payload->>'action') = ${action}`,
  email: (email) =>
    sql`(a.payload->>'actor_username') ILIKE ${contains(email)}`,
  from: (from) => sql`a.created_at >= ${from}`,
  to: (to) => sql`a.created_at <= ${to}`,
});

export function listEvents(sql, filters, { limit, offset }) {
  return sql`
    SELECT ae.id, ae.created_at, ae.action, ae.source, ae.status, ae.user_id, ae.email,
           p.username, ae.target_user_id, tp.username AS target_username,
           ae.ip, ae.method, ae.path, ae.body
    FROM public.audit_events ae
    LEFT JOIN public.profile p  ON p.id  = ae.user_id
    LEFT JOIN public.profile tp ON tp.id = ae.target_user_id
    ${where(sql, eventConditions(sql), filters)}
    ORDER BY ae.created_at DESC, ae.id DESC
    LIMIT ${limit} OFFSET ${offset}
  `;
}

export function countEvents(sql, filters) {
  return sql`
    SELECT COUNT(*)::int AS total
    FROM public.audit_events ae
    LEFT JOIN public.profile p ON p.id = ae.user_id
    ${where(sql, eventConditions(sql), filters)}
  `;
}

export function listAuthEvents(sql, filters, { limit, offset }) {
  return sql`
    SELECT a.id, a.created_at, a.ip_address AS ip,
           a.payload->>'action'         AS action,
           a.payload->>'log_type'       AS log_type,
           a.payload->>'actor_id'       AS user_id,
           a.payload->>'actor_username' AS email,
           a.payload->>'provider'       AS provider,
           (a.payload->>'actor_via_sso')::boolean AS via_sso,
           p.username
    FROM auth.audit_log_entries a
    LEFT JOIN public.profile p ON p.id::text = a.payload->>'actor_id'
    ${where(sql, authConditions(sql), filters)}
    ORDER BY a.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;
}

export function countAuthEvents(sql, filters) {
  return sql`SELECT COUNT(*)::int AS total FROM auth.audit_log_entries a ${where(sql, authConditions(sql), filters)}`;
}
