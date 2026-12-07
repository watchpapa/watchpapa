import { getSqlFromEnv } from "./db.js";

// Fire-and-forget audit row for a Worker mutation. Runs AFTER the handler via
// executionCtx.waitUntil so the response is never delayed.
//
//   auditLog(action, bodyFields = [])
//     action     — a key from auditActions.js
//     bodyFields — allowlist of request-body keys to record. Defaults to NONE
//                  (an earlier version stored the whole body when omitted —
//                  a footgun for any route that ever carried a secret).
//
// Handlers can add context after the fact:
//   c.set("audit", { targetUserId, extra: { … } })
// `targetUserId` fills audit_events.target_user_id (admin actions on another
// account); `extra` is merged into the recorded body (counts, ids…).
// Rows also carry the response status (attempt vs success) and source='worker'.

// A body that is missing or not a JSON object records nothing.
async function readAllowedFields(c, bodyFields) {
  if (bodyFields.length === 0) {
    return {};
  }
  try {
    return pickBodyFields(await c.req.raw.clone().json(), bodyFields);
  } catch {
    return {};
  }
}

export function auditLog(action, bodyFields = []) {
  return async (c, next) => {
    // Read before the handler runs, which may consume the body.
    const picked = await readAllowedFields(c, bodyFields);

    await next();

    const entry = buildAuditEntry({
      action,
      user: c.get("user"),
      ctx: c.get("audit"),
      method: c.req.method,
      url: c.req.url,
      ip: c.req.header("cf-connecting-ip"),
      status: c.res?.status,
      picked,
    });

    c.executionCtx.waitUntil(writeAuditRowEnv(c.env, entry));
  };
}

// Takes `env`, not a Hono context, so the import-job cron handler (cron.js) can
// use it too.
export async function writeAuditRowEnv(env, e) {
  const sql = getSqlFromEnv(env);
  try {
    await sql`
      INSERT INTO public.audit_events (action, user_id, email, ip, method, path, body, status, target_user_id, source)
      VALUES (${e.action}, ${e.userId}, ${e.email}, ${e.ip}, ${e.method}, ${e.path}, ${e.body}::jsonb,
              ${e.status}, ${e.targetUserId}, 'worker')
    `;
  } catch (err) {
    console.error("[AUDIT] DB write failed:", err?.message);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

// Convenience for handlers: attach target/extra context to the pending row.
export function setAudit(c, patch) {
  c.set("audit", { ...(c.get("audit") ?? {}), ...patch });
}

// Who did it: both are null for a request without a signed-in user.
function actorOf(user) {
  return { userId: user?.id ?? null, email: user?.email ?? null };
}

// Pure: the row the middleware writes.
export function buildAuditEntry({
  action,
  user,
  ctx,
  method,
  url,
  ip,
  status,
  picked,
}) {
  return {
    action,
    ...actorOf(user),
    ip: ip ?? null,
    method,
    path: new URL(url).pathname,
    status: status ?? null,
    targetUserId: ctx?.targetUserId ?? null,
    body: JSON.stringify({ ...picked, ...ctx?.extra }),
  };
}

export function pickBodyFields(raw, bodyFields = []) {
  if (!raw || bodyFields.length === 0) return {};
  return Object.fromEntries(
    bodyFields.filter((k) => k in raw).map((k) => [k, raw[k]]),
  );
}
