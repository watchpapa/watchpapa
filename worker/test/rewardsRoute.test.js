import { describe, it, expect, vi, beforeEach } from "vitest";
import { rewards } from "../src/routes/rewards.js";
import { fakeSql } from "./helpers/fakeSql.js";
import { send } from "./helpers/request.js";

const current = vi.hoisted(() => ({ database: null }));
vi.mock("postgres", () => ({ default: () => current.database.sql }));
vi.mock("../src/auth.js", async () => ({
  requireAuth: (await import("./helpers/request.js")).signIn,
}));

const CODE = {
  id: 7,
  tier: "pro",
  duration_days: 30,
  max_uses: 2,
  current_uses: 1,
};

let database;

beforeEach(() => {
  database = current.database = fakeSql();
  database.on("FROM public.reward_codes WHERE code", [CODE]);
  database.on("SET current_uses", [{ id: CODE.id }]);
});

const statements = () =>
  database.queries.filter((q) => !q.text.includes("audit_events"));

const writes = () => statements().filter((q) => !/^SELECT id\b/.test(q.text));

const claim = (body = { code: "welcome" }) =>
  send(rewards, "/claim", { method: "POST", body });

// Contract for POST /claim:
// - the code is trimmed and upper-cased; none is 400
// - an unknown, inactive or expired code is 404, a used-up one 410, one the user
//   already has 409; none of these writes anything
// - otherwise the claim, the counter and the plan upgrade are written for the
//   signed-in user, and the answer names the plan and its length
describe("POST /claim", () => {
  it.each(["{", {}, { code: "   " }])("rejects %j", async (body) => {
    const res = await claim(body);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "code is required" });
    expect(statements()).toEqual([]);
  });

  it("looks the code up trimmed and upper-cased", async () => {
    await claim({ code: "  welcome " });

    expect(statements()[0].values).toEqual(["WELCOME"]);
  });

  it("answers 404 for a code that cannot be used", async () => {
    database.on("FROM public.reward_codes WHERE code", []);

    const res = await claim();

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: "Reward code not found or no longer active",
    });
    expect(statements()).toHaveLength(1);
  });

  it("answers 410 for a code with no uses left", async () => {
    database.on("FROM public.reward_codes WHERE code", [
      { ...CODE, current_uses: 2 },
    ]);

    const res = await claim();

    expect(res.status).toBe(410);
    expect(await res.json()).toEqual({
      error: "This reward code has no uses remaining",
    });
    expect(statements()).toHaveLength(1);
  });

  it("answers 409 when the user already claimed it", async () => {
    database.on("FROM public.reward_code_claims", [{ id: 1 }]);

    const res = await claim();

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "You have already claimed this reward code",
    });
    expect(statements().map((q) => q.values)).toEqual([
      ["WELCOME"],
      [7, "user-1"],
    ]);
  });

  it("writes the counter, the claim and the upgrade", async () => {
    const res = await claim();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      tier: "pro",
      durationDays: 30,
    });
    expect(
      statements()
        .slice(2)
        .map((q) => q.values),
    ).toEqual([[7], [7, "user-1"], ["user-1", "pro", 30]]);
    expect(database.isClosed).toBe(true);
  });

  it("answers 410 when the last use went to someone else", async () => {
    database.on("SET current_uses", []);

    const res = await claim();

    expect(res.status).toBe(410);
    expect(statements()).toHaveLength(3);
  });

  it("lets a code without a limit be claimed", async () => {
    database.on("FROM public.reward_codes WHERE code", [
      { ...CODE, max_uses: null, current_uses: 900 },
    ]);

    const res = await claim();

    expect(res.status).toBe(200);
  });

  it("answers 500 without details when writing fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    database.on("INSERT INTO public.reward_code_claims", new Error("secret"));

    const res = await claim();

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal server error" });
    expect(writes()).not.toContainEqual(
      expect.objectContaining({
        text: expect.stringContaining("apply_tier_upgrade"),
      }),
    );
  });
});
