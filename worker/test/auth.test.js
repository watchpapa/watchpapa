import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { Hono } from "hono";
import { SignJWT, generateKeyPair, exportJWK } from "jose";
import { requireAuth, requireAdmin, requireEditor } from "../src/auth.js";

const SUPABASE_URL = "https://project.supabase.test";
const ISSUER = `${SUPABASE_URL}/auth/v1`;

// The only parts replaced: where the public keys come from, and the database.
const keys = vi.hoisted(() => ({ publicJwk: null }));
const database = vi.hoisted(() => ({ sql: null }));

vi.mock("jose", async (importOriginal) => {
  const jose = await importOriginal();
  return {
    ...jose,
    createRemoteJWKSet: () =>
      jose.createLocalJWKSet({ keys: [keys.publicJwk] }),
  };
});
vi.mock("postgres", () => ({ default: () => database.sql }));

let privateKey;

beforeAll(async () => {
  const pair = await generateKeyPair("ES256");
  privateKey = pair.privateKey;
  keys.publicJwk = await exportJWK(pair.publicKey);
});

function signToken({
  sub = "user-1",
  email = "a@b.test",
  issuer = ISSUER,
  audience = "authenticated",
  expiresIn = "1h",
  key = privateKey,
} = {}) {
  return new SignJWT({ ...(email && { email }), ...(sub && { sub }) })
    .setProtectedHeader({ alg: "ES256" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime(expiresIn)
    .sign(key);
}

const executionCtx = { waitUntil: () => {}, passThroughOnException: () => {} };

function request(app, headers = {}) {
  return app.request(
    "/",
    { headers },
    { SUPABASE_URL: `${SUPABASE_URL}/`, HYPERDRIVE: {} },
    executionCtx,
  );
}

// Contract for requireAuth:
// - a Bearer token signed by the project, for this issuer and audience, not
//   expired and with a subject, sets `user` to { id, email } and goes on
// - everything else is 401 { error: "Unauthorized" }
describe("requireAuth", () => {
  const app = new Hono().get("/", requireAuth, (c) => c.json(c.get("user")));

  it("sets the user of a valid token", async () => {
    const token = await signToken();

    const res = await request(app, { Authorization: `Bearer ${token}` });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "user-1", email: "a@b.test" });
  });

  it("gives a user without an email a null email", async () => {
    const token = await signToken({ email: null });

    const res = await request(app, { Authorization: `Bearer ${token}` });

    expect(await res.json()).toEqual({ id: "user-1", email: null });
  });

  it.each([
    ["no subject", { sub: null }],
    ["another issuer", { issuer: "https://other.test/auth/v1" }],
    ["another audience", { audience: "anon" }],
    ["an expired time", { expiresIn: "-1h" }],
  ])("rejects a token with %s", async (_, claims) => {
    const token = await signToken(claims);

    const res = await request(app, { Authorization: `Bearer ${token}` });

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("rejects a token signed with another key", async () => {
    const other = await generateKeyPair("ES256");
    const token = await signToken({ key: other.privateKey });

    const res = await request(app, { Authorization: `Bearer ${token}` });

    expect(res.status).toBe(401);
  });

  it.each([
    ["no header", {}],
    ["another scheme", { Authorization: "Basic abc" }],
    ["a broken token", { Authorization: "Bearer not-a-token" }],
  ])("rejects a request with %s", async (_, headers) => {
    const res = await request(app, headers);

    expect(res.status).toBe(401);
  });
});

// Contract for the role checks (run after requireAuth):
// - the role comes from the profile table, never from the token
// - allowed roles go on with `role` set, all others get 403
// - a database error is 500 and the handler does not run
// - the connection is closed in every case
describe.each([
  { name: "requireAdmin", middleware: requireAdmin, allowed: [4] },
  { name: "requireEditor", middleware: requireEditor, allowed: [3, 4] },
])("$name", ({ middleware, allowed }) => {
  const handler = vi.fn((c) => c.json({ role: c.get("role") }));
  const app = new Hono().get(
    "/",
    async (c, next) => {
      c.set("user", { id: "user-1" });
      await next();
    },
    middleware,
    handler,
  );

  let queries;
  let isClosed;

  function useDatabase(answer) {
    const sql = async (strings, ...values) => {
      queries.push({ text: strings.join("?"), values });
      return answer();
    };
    sql.end = async () => {
      isClosed = true;
    };
    database.sql = sql;
  }

  beforeEach(() => {
    queries = [];
    isClosed = false;
    handler.mockClear();
  });

  it.each(allowed)("lets role %i through", async (role) => {
    useDatabase(() => [{ role }]);

    const res = await request(app);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ role });
    expect(isClosed).toBe(true);
  });

  it("asks for the role of the signed-in user", async () => {
    useDatabase(() => [{ role: 4 }]);

    await request(app);

    expect(queries).toEqual([
      {
        text: "SELECT role FROM public.profile WHERE id = ?",
        values: ["user-1"],
      },
    ]);
  });

  it.each(
    [0, 1, 2, 3, 4, 5]
      .filter((role) => !allowed.includes(role))
      .map((role) => [`role ${role}`, [{ role }]])
      .concat([["no profile", []]]),
  )("forbids %s", async (_, rows) => {
    useDatabase(() => rows);

    const res = await request(app);

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Forbidden" });
    expect(handler).not.toHaveBeenCalled();
    expect(isClosed).toBe(true);
  });

  it("answers 500 when the database fails", async () => {
    useDatabase(() => {
      throw new Error("connection lost");
    });

    const res = await request(app);

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal server error" });
    expect(handler).not.toHaveBeenCalled();
    expect(isClosed).toBe(true);
  });
});
