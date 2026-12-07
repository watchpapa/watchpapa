import { createRemoteJWKSet, jwtVerify } from "jose";
import { withSql } from "./db.js";
import {
  FORBIDDEN,
  INTERNAL_SERVER_ERROR,
  UNAUTHORIZED,
} from "./httpStatus.js";

// The values of profile.role that grant something (0 is a normal user).
export const ROLE = Object.freeze({ EDITOR: 3, ADMIN: 4 });

const BEARER_PREFIX = "Bearer ";

// Verify the Supabase access token locally against the project JWKS (ES256).
// No network round-trip to Supabase Auth per request — the JWKS is fetched once
// and cached by jose (module-level singleton keyed by SUPABASE_URL).

let jwks = null;
let jwksUrl = null;

function getJwks(supabaseUrl) {
  const url = `${supabaseUrl}/auth/v1/.well-known/jwks.json`;
  if (!jwks || jwksUrl !== url) {
    jwks = createRemoteJWKSet(new URL(url));
    jwksUrl = url;
  }
  return jwks;
}

async function verify(c) {
  const auth = c.req.header("Authorization") ?? "";
  if (!auth.startsWith(BEARER_PREFIX)) {
    return null;
  }
  const token = auth.slice(BEARER_PREFIX.length);
  const supabaseUrl = (c.env.SUPABASE_URL ?? "").replace(/\/$/, "");
  try {
    const { payload } = await jwtVerify(token, getJwks(supabaseUrl), {
      issuer: `${supabaseUrl}/auth/v1`,
      audience: "authenticated",
    });
    if (!payload.sub) return null;
    return { id: payload.sub, email: payload.email ?? null };
  } catch {
    return null;
  }
}

// Hono middleware: 401 unless a valid token; sets c.get('user').
export async function requireAuth(c, next) {
  const user = await verify(c);
  if (!user) {
    return c.json({ error: "Unauthorized" }, UNAUTHORIZED);
  }
  c.set("user", user);
  await next();
}

async function findRole(sql, userId) {
  const rows = await sql`SELECT role FROM public.profile WHERE id = ${userId}`;
  return Number(rows[0]?.role);
}

// Runs after requireAuth. The role is read from the database on every request,
// so a crafted token cannot claim one.
function requireRole(allowedRoles) {
  return async (c, next) => {
    let role;
    try {
      role = await withSql(c, (sql) => findRole(sql, c.get("user").id));
    } catch {
      return c.json({ error: "Internal server error" }, INTERNAL_SERVER_ERROR);
    }
    if (!allowedRoles.includes(role)) {
      return c.json({ error: "Forbidden" }, FORBIDDEN);
    }
    c.set("role", role);
    await next();
  };
}

export const requireAdmin = requireRole([ROLE.ADMIN]);
export const requireEditor = requireRole([ROLE.EDITOR, ROLE.ADMIN]);
