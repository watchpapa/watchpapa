import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";
import { auditLog, setAudit } from "../src/audit.js";

// The database driver is the only part replaced.
const database = vi.hoisted(() => ({ sql: null }));
vi.mock("postgres", () => ({ default: () => database.sql }));

let inserted;
let isClosed;
let pending;

function useDatabase({ isFailing = false } = {}) {
  const sql = async (strings, ...values) => {
    if (isFailing) {
      throw new Error("connection lost");
    }
    inserted.push(values);
  };
  sql.end = async () => {
    isClosed = true;
  };
  database.sql = sql;
}

beforeEach(() => {
  inserted = [];
  isClosed = false;
  pending = [];
  useDatabase();
});

const executionCtx = {
  waitUntil: (promise) => pending.push(promise),
  passThroughOnException: () => {},
};

function appWith(bodyFields, handler = (c) => c.json({ ok: true })) {
  return new Hono().post(
    "/things",
    async (c, next) => {
      c.set("user", { id: "user-1", email: "a@b.test" });
      await next();
    },
    auditLog("thing_made", bodyFields),
    handler,
  );
}

async function post(app, body) {
  const res = await app.request(
    "/things?token=secret",
    { method: "POST", body, headers: { "cf-connecting-ip": "203.0.113.7" } },
    { HYPERDRIVE: {} },
    executionCtx,
  );
  await Promise.all(pending);
  return res;
}

// The values of the insert, in the order of its columns.
function row() {
  const [action, userId, email, ip, method, path, body, status, target] =
    inserted[0];
  return {
    action,
    userId,
    email,
    ip,
    method,
    path,
    body: JSON.parse(body),
    status,
    target,
  };
}

// Contract for the auditLog middleware:
// - one row per request, written after the handler, with the response status
// - of the request body only the allowlisted fields are recorded; by default none
// - a handler can add a target user and extra fields with setAudit
// - the path is recorded without its query string
// - a failing write is logged and never changes the response
describe("auditLog", () => {
  it("records who did what, from where, and the outcome", async () => {
    await post(
      appWith([], (c) => c.json({ error: "no" }, 409)),
      "{}",
    );

    expect(row()).toEqual({
      action: "thing_made",
      userId: "user-1",
      email: "a@b.test",
      ip: "203.0.113.7",
      method: "POST",
      path: "/things",
      body: {},
      status: 409,
      target: null,
    });
    expect(isClosed).toBe(true);
  });

  it.each([
    ["nothing by default", undefined, {}],
    ["only the allowlisted fields", ["code", "absent"], { code: "X" }],
  ])("records %s of the body", async (_, bodyFields, recorded) => {
    await post(appWith(bodyFields), '{"code":"X","password":"hunter2"}');

    expect(row().body).toEqual(recorded);
  });

  it.each(["not json", "5", "null"])(
    "records no body fields for the body %j",
    async (body) => {
      await post(appWith(["code"]), body);

      expect(row().body).toEqual({});
    },
  );

  it("leaves the body readable for the handler", async () => {
    const app = appWith(["code"], async (c) => c.json(await c.req.json()));

    const res = await post(app, '{"code":"X"}');

    expect(await res.json()).toEqual({ code: "X" });
  });

  it("merges what the handler adds with setAudit", async () => {
    const app = appWith(["code"], (c) => {
      setAudit(c, { targetUserId: "user-2" });
      setAudit(c, { extra: { count: 3 } });
      return c.json({ ok: true });
    });

    await post(app, '{"code":"X"}');

    expect(row().target).toBe("user-2");
    expect(row().body).toEqual({ code: "X", count: 3 });
  });

  it("answers normally when the write fails", async () => {
    useDatabase({ isFailing: true });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await post(appWith([]), "{}");

    expect(res.status).toBe(200);
    expect(log).toHaveBeenCalledWith(
      "[AUDIT] DB write failed:",
      "connection lost",
    );
    expect(isClosed).toBe(true);
    log.mockRestore();
  });
});
