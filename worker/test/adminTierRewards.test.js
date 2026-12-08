import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { tierRewards } from "../src/routes/admin/tierRewards.js";
import { admin } from "../src/routes/admin/index.js";
import { fakeSql } from "./helpers/fakeSql.js";
import { send, signedIn, SIGNED_IN_USER } from "./helpers/request.js";

const current = vi.hoisted(() => ({ database: null, isAdmin: true }));
vi.mock("postgres", () => ({ default: () => current.database.sql }));
vi.mock("../src/auth.js", async (importOriginal) => ({
  ...(await importOriginal()),
  requireAuth: (await import("./helpers/request.js")).signIn,
  requireAdmin: async (c, next) =>
    current.isAdmin ? next() : c.json({ error: "Forbidden" }, 403),
}));

const NOW = new Date("2026-12-08T12:00:00Z");
const ADA = "22222222-2222-2222-2222-222222222222";
const BEN = "33333333-3333-3333-3333-333333333333";

let database;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  database = current.database = fakeSql();
  current.isAdmin = true;
});

afterEach(() => vi.useRealTimers());

const app = signedIn(tierRewards);
const statements = () =>
  database.queries.filter((q) => !q.text.includes("audit_events"));
const issue = (body) => send(app, "/", { method: "POST", body });

// Contract for reading:
// - the history of reward batches
// - for a plan, how many users there are and how many would gain
describe("reading tier rewards", () => {
  it("lists the batches", async () => {
    database.on("FROM public.tier_reward", [{ batch_id: "b" }]);

    const res = await send(app, "/");

    expect(await res.json()).toEqual({ batches: [{ batch_id: "b" }] });
  });

  it("counts who is eligible", async () => {
    database.on("AS eligible", [{ total: 9, eligible: 4 }]);

    const res = await send(app, "/eligible-count?tier=pro");

    expect(await res.json()).toEqual({ total: 9, eligible: 4 });
    expect(statements()[0].values).toEqual(["pro"]);
  });

  it("rejects an unknown plan", async () => {
    const res = await send(app, "/eligible-count?tier=god");

    expect(res.status).toBe(400);
    expect(statements()).toEqual([]);
  });
});

// Contract for issuing:
// - the admin is never a recipient; ids travel as one comma-joined string
// - recipients are upgraded and get one ledger row with the batch id and expiry
// - the answer counts who got it and, for a hand-picked set, who was skipped
describe("issuing a reward", () => {
  const all = { tier: "pro", durationDays: 2, target: "all" };
  const selected = { tier: "pro", target: "selected", userIds: [ADA, BEN] };

  beforeEach(() => database.on("SELECT p.id", [{ id: ADA }]));

  it("rejects an invalid request", async () => {
    const res = await issue("{");

    expect(res.status).toBe(400);
    expect(statements()).toEqual([]);
  });

  it("rewards everyone who would gain", async () => {
    const res = await issue(all);

    const body = await res.json();
    expect(body).toMatchObject({ ok: true, granted: 1, skipped: null });
    const [find, upgrade, ledger] = statements();
    expect(find.values).toEqual([SIGNED_IN_USER.id, "pro"]);
    expect(upgrade.values).toEqual(["pro", 2, ADA]);
    expect(ledger.values).toEqual([
      body.batchId,
      "pro",
      2,
      "2026-12-10T12:00:00.000Z",
      null,
      SIGNED_IN_USER.id,
      ADA,
    ]);
  });

  it("counts who was skipped of a hand-picked set", async () => {
    const res = await issue(selected);

    expect(await res.json()).toMatchObject({ granted: 1, skipped: 1 });
    expect(statements()[0].values).toEqual([
      SIGNED_IN_USER.id,
      `${ADA},${BEN}`,
      "pro",
    ]);
  });

  it("writes nothing when nobody would gain", async () => {
    database.on("SELECT p.id", []);

    const res = await issue(selected);

    expect(await res.json()).toMatchObject({ granted: 0, skipped: 2 });
    expect(statements()).toHaveLength(1);
  });
});

// Contract for the admin router: nothing is reached without the admin check.
describe("admin router", () => {
  const paths = [
    "/users/staff",
    "/stats/tiers",
    "/reward-codes",
    "/tier-rewards",
    "/referrals/leaderboard",
    "/audit-log/actions",
    "/announcements",
  ];

  it.each(paths)("refuses %s to others", async (path) => {
    current.isAdmin = false;

    const res = await send(admin, path);

    expect(res.status).toBe(403);
    expect(database.queries).toEqual([]);
  });
});
