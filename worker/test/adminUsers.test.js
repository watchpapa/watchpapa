import { describe, it, expect, vi, beforeEach } from "vitest";
import { users } from "../src/routes/admin/users.js";
import { fakeSql } from "./helpers/fakeSql.js";
import { send, signedIn, SIGNED_IN_USER } from "./helpers/request.js";

const current = vi.hoisted(() => ({ database: null }));
vi.mock("postgres", () => ({ default: () => current.database.sql }));

let database;

beforeEach(() => {
  database = current.database = fakeSql();
  database.on("SELECT id FROM public.profile", [{ id: "other" }]);
});

const app = signedIn(users);
const statements = () =>
  database.queries.filter((q) => !q.text.includes("audit_events"));
const audited = () =>
  database.queries.find((q) => q.text.includes("audit_events"));

const OWN = SIGNED_IN_USER.id;
const DAYS_ERROR = "durationDays must be a positive integer or null";

// Contract for GET /search and /staff:
// - the search needs 2 characters and matches email or username
// - staff are the editors and admins
describe("finding users", () => {
  it("rejects a search of one character", async () => {
    const res = await send(app, "/search?email=%20a%20");

    expect(res.status).toBe(400);
    expect(statements()).toEqual([]);
  });

  it("searches email and username", async () => {
    database.on("ILIKE", [{ id: "u" }]);

    const res = await send(app, "/search?email=ab");

    expect(await res.json()).toEqual({ users: [{ id: "u" }] });
    expect(statements()[0].values).toEqual(["%ab%", "%ab%"]);
  });

  it("lists the staff", async () => {
    database.on("p.role IN (3, 4)", [{ id: "s" }]);

    const res = await send(app, "/staff");

    expect(await res.json()).toEqual({ staff: [{ id: "s" }] });
  });
});

// Contract for the three changes to a user:
// - the input is checked, an unknown user is 404
// - nobody changes their own role or plan with PATCH
// - the audit row names the user acted on
describe("changing a user", () => {
  const change = (method, path, body) => send(app, path, { method, body });

  it.each([
    ["PATCH", "/other/role", { role: 2 }, "role must be 0, 3, or 4"],
    ["PATCH", "/other/role", { role: "4" }, "role must be 0, 3, or 4"],
    ["PATCH", `/${OWN}/role`, { role: 0 }, "Cannot modify your own role"],
    [
      "POST",
      "/other/grant-tier",
      { tier: "free" },
      "tier must be one of: premium, pro, pro_plus",
    ],
    ["POST", "/other/grant-tier", { tier: "pro", durationDays: 0 }, DAYS_ERROR],
    [
      "PATCH",
      "/other/tier",
      { tier: "gold" },
      "tier must be one of: free, premium, pro, pro_plus, god",
    ],
    ["PATCH", `/${OWN}/tier`, { tier: "pro" }, "Cannot modify your own tier"],
    ["PATCH", "/other/tier", { tier: "pro", durationDays: "x" }, DAYS_ERROR],
  ])("%s %s rejects %j", async (method, path, body, error) => {
    const res = await change(method, path, body);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
  });

  it.each([
    ["PATCH", "/other/role", { role: 3 }],
    ["POST", "/other/grant-tier", { tier: "pro" }],
    ["PATCH", "/other/tier", { tier: "pro" }],
  ])("%s %s knows no such user", async (method, path, body) => {
    database.on("SELECT id FROM public.profile", []);

    const res = await change(method, path, body);

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "User not found" });
    expect(statements()).toHaveLength(1);
  });

  it("sets the role and audits the target", async () => {
    const res = await change("PATCH", "/other/role", { role: 3 });

    expect(await res.json()).toEqual({ ok: true });
    expect(statements()[1].values).toEqual([3, "other"]);
    expect(audited().values).toContain("other");
  });

  it.each([
    [{ tier: "pro", durationDays: 30 }, 30],
    [{ tier: "pro", durationDays: "" }, null],
  ])("grants an upgrade: %j", async (body, days) => {
    await change("POST", "/other/grant-tier", body);

    expect(statements()[1].text).toContain("apply_tier_upgrade");
    expect(statements()[1].values).toEqual(["other", "pro", days]);
  });

  it.each([
    [{ tier: "free" }, "DELETE FROM public.user_subscriptions", ["other"]],
    [{ tier: "god" }, "VALUES (?, ?, 'admin', NULL, now())", ["other", "god"]],
    [
      { tier: "pro", durationDays: 7 },
      "|| ' days')::interval",
      ["other", "pro", "7"],
    ],
  ])("sets the plan: %j", async (body, statement, values) => {
    const res = await change("PATCH", "/other/tier", body);

    expect(await res.json()).toEqual({ ok: true });
    expect(statements()[1].text).toContain(statement);
    expect(statements()[1].values).toEqual(values);
  });
});
