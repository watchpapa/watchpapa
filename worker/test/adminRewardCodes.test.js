import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { rewardCodes } from "../src/routes/admin/rewardCodes.js";
import { fakeSql } from "./helpers/fakeSql.js";
import { send, signedIn } from "./helpers/request.js";

const current = vi.hoisted(() => ({ database: null }));
vi.mock("postgres", () => ({ default: () => current.database.sql }));

const NOW = new Date("2026-12-08T12:00:00Z");

let database;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  database = current.database = fakeSql();
});

afterEach(() => vi.useRealTimers());

const app = signedIn(rewardCodes);
const statements = () =>
  database.queries.filter((q) => !q.text.includes("audit_events"));
const get = (path) => send(app, path);
const post = (path, body) => send(app, path, { method: "POST", body });

const TIER_ERROR = "tier must be premium, pro, or pro_plus";
const OPTION_ERRORS = [
  [{ durationDays: 0 }, "durationDays must be a positive integer or null"],
  [{ maxUses: "x" }, "maxUses must be a positive integer or null"],
  [{ expiresAt: "soon" }, "expiresAt must be a valid date or null"],
];
const PAST = { expiresAt: "2026-12-08T11:59:59Z" };

// Contract for GET /:
// - page and limit are clamped (1.., 1..100, default 50)
// - status narrows the list and the total alike; anything else lists everything
describe("GET /", () => {
  beforeEach(() => database.on("COUNT(*)", [{ total: 3 }]));

  it.each([
    { query: "", page: 1, limit: 50, offset: 0 },
    { query: "?page=3&limit=10", page: 3, limit: 10, offset: 20 },
    { query: "?page=-1&limit=1000", page: 1, limit: 100, offset: 0 },
    { query: "?page=x&limit=0", page: 1, limit: 50, offset: 0 },
  ])("pages $query", async ({ query, page, limit, offset }) => {
    const res = await get(`/${query}`);

    expect(await res.json()).toEqual({ codes: [], total: 3, page, limit });
    expect(statements()[0].values).toEqual([limit, offset]);
  });

  it.each([
    ["active", "WHERE is_active = true AND"],
    ["expired", "WHERE expires_at IS NOT NULL AND expires_at <= now()"],
    ["depleted", "WHERE max_uses IS NOT NULL AND current_uses >= max_uses"],
    ["inactive", "WHERE is_active = false"],
  ])("narrows to %s codes", async (status, where) => {
    await get(`/?status=${status}`);

    expect(statements()[0].text).toContain(where);
    expect(statements()[1].text).toContain(where);
  });

  it("lists everything for an unknown status", async () => {
    await get("/?status=other");

    expect(statements()[1].text).toBe(
      "SELECT COUNT(*)::int AS total FROM public.reward_codes",
    );
  });
});

// Contract for POST /generate:
// - count 1..1000, a known tier and valid options (expiry in the future)
// - makes that many different codes of up to 8 capitals and digits, trying
//   again when a code is taken
describe("POST /generate", () => {
  const body = { count: 3, tier: "pro" };
  const insertRows = ([code]) => [{ code }];

  it.each([
    [{ tier: "pro" }, "count must be an integer between 1 and 1000"],
    [{ ...body, count: 1001 }, "count must be an integer between 1 and 1000"],
    [{ ...body, tier: "god" }, TIER_ERROR],
    ...OPTION_ERRORS.map(([option, error]) => [{ ...body, ...option }, error]),
    [{ ...body, ...PAST }, "expiresAt must be a valid future date or null"],
  ])("rejects %j", async (input, error) => {
    const res = await post("/generate", input);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
    expect(statements()).toEqual([]);
  });

  it("creates the asked number of codes", async () => {
    database.on("INSERT INTO public.reward_codes", insertRows);

    const res = await post("/generate", { ...body, maxUses: 5 });

    const { codes } = await res.json();
    expect(new Set(codes.map((c) => c.code)).size).toBe(3);
    codes.forEach((c) => expect(c.code).toMatch(/^[A-Z0-9]{1,8}$/));
    expect(statements()[0].values.slice(1)).toEqual(["pro", null, 5, null]);
  });

  it("tries another code when one is taken", async () => {
    let tries = 0;
    database.on("INSERT INTO public.reward_codes", (values) =>
      tries++ === 0 ? [] : insertRows(values),
    );

    const res = await post("/generate", { count: 1, tier: "pro" });

    expect((await res.json()).codes).toHaveLength(1);
    expect(statements()).toHaveLength(2);
  });

  it("answers 500 without details when storing fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    database.on("INSERT INTO public.reward_codes", new Error("secret"));

    const res = await post("/generate", body);

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal server error" });
  });
});

// Contract for GET /export: the matching codes as a CSV download named by date.
describe("GET /export", () => {
  it("writes one line per code, empty for what is not set", async () => {
    database.on("FROM public.reward_codes", [
      {
        code: "ABC",
        tier: "pro",
        duration_days: null,
        max_uses: null,
        current_uses: 0,
        expires_at: null,
        is_active: true,
        status: "active",
        created_at: "2026-01-01",
      },
    ]);

    const res = await get("/export");

    expect(res.headers.get("content-type")).toBe("text/csv");
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="reward-codes-2026-12-08.csv"',
    );
    const [header, line] = (await res.text()).trim().split(/\r?\n/);
    expect(header).toContain("current_uses");
    expect(line).toContain("ABC");
    expect(line).not.toContain("null");
  });
});

// Contract for POST /bulk:
// - action enable | disable | delete on 1..500 positive ids
// - codes that were claimed are not deleted (409 names them)
describe("POST /bulk", () => {
  it.each([
    [{ ids: [1] }, "action must be enable, disable, or delete"],
    [{ action: "delete", ids: [] }, "ids must be a non-empty array"],
    [{ action: "delete", ids: [1, "x"] }, "All ids must be positive integers"],
    [
      { action: "delete", ids: Array.from({ length: 501 }, (_, i) => i + 1) },
      "Cannot act on more than 500 codes at once",
    ],
  ])("rejects %#", async (input, error) => {
    const res = await post("/bulk", input);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
    expect(statements()).toEqual([]);
  });

  it.each([
    ["enable", true],
    ["disable", false],
  ])("can %s", async (action, isActive) => {
    const res = await post("/bulk", { action, ids: [1, 2] });

    expect(await res.json()).toEqual({ ok: true, count: 2 });
    expect(statements()).toHaveLength(1);
    expect(statements()[0].text).toContain("UPDATE public.reward_codes");
    expect(statements()[0].text).toContain("SET is_active = ?");
    expect(statements()[0].values[0]).toBe(isActive);
  });

  it("can delete", async () => {
    const res = await post("/bulk", { action: "delete", ids: [1, 2] });

    expect(await res.json()).toEqual({ ok: true, count: 2 });
    expect(statements().at(-1).text).toContain(
      "DELETE FROM public.reward_codes",
    );
  });

  it("does not delete claimed codes", async () => {
    database.on("EXISTS", [{ code: "A" }, { code: "B" }]);

    const res = await post("/bulk", { action: "delete", ids: [1, 2] });

    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("A, B");
    expect(statements()).toHaveLength(1);
  });
});

// Contract for the routes on one code:
// - an id that is not a positive number is 400, an unknown one 404
describe("one code", () => {
  const calls = [
    { method: "GET", path: "/claims" },
    { method: "PATCH", path: "", body: { isActive: true } },
    { method: "PUT", path: "", body: { tier: "pro", isActive: true } },
    { method: "DELETE", path: "" },
  ];

  it.each(calls)("$method rejects a bad id", async ({ method, path, body }) => {
    const res = await send(app, `/0${path}`, { method, body });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Invalid code id" });
  });

  it.each(calls)("$method knows no code 9", async ({ method, path, body }) => {
    const res = await send(app, `/9${path}`, { method, body });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Code not found" });
    expect(statements()).toHaveLength(1);
  });

  describe("that exists", () => {
    beforeEach(() =>
      database.on("SELECT id FROM public.reward_codes", [{ id: 9 }]),
    );

    it("lists its claims", async () => {
      database.on("FROM public.reward_code_claims", [{ username: "a" }]);

      const res = await get("/9/claims");

      expect(await res.json()).toEqual({ claims: [{ username: "a" }] });
    });

    it("is switched on or off", async () => {
      const res = await send(app, "/9", {
        method: "PATCH",
        body: { isActive: false },
      });

      expect(await res.json()).toEqual({ ok: true });
      expect(statements().at(-1).values).toEqual([false, 9]);
    });

    it("is rewritten, and may get a past expiry", async () => {
      const res = await send(app, "/9", {
        method: "PUT",
        body: { tier: "premium", isActive: true, maxUses: 3, ...PAST },
      });

      expect(res.status).toBe(200);
      expect(statements().at(-1).values).toEqual([
        "premium",
        null,
        3,
        PAST.expiresAt,
        true,
        9,
      ]);
    });

    it.each([
      [{ claims: 0 }, 200],
      [{ claims: 2 }, 409],
    ])("is deleted only without claims: %j", async ({ claims }, status) => {
      database.on("COUNT(*)", [{ total: claims }]);

      const res = await send(app, "/9", { method: "DELETE" });

      expect(res.status).toBe(status);
      expect(statements().some((q) => q.text.startsWith("DELETE"))).toBe(
        status === 200,
      );
    });
  });

  it.each([
    ["PATCH", {}, "isActive must be a boolean"],
    ["PUT", { isActive: true }, TIER_ERROR],
    ["PUT", { tier: "pro" }, "isActive must be a boolean"],
    ["PUT", { tier: "pro", maxUses: 0 }, OPTION_ERRORS[1][1]],
  ])("%s rejects %j", async (method, body, error) => {
    const res = await send(app, "/9", { method, body });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
  });
});

// Contract for POST /: a code of 2..32 capitals and digits (stored upper-case),
// a known tier and valid options; a name in use is 409.
describe("POST /", () => {
  const body = { code: " spring26 ", tier: "pro" };

  it.each([
    [
      { ...body, code: "a" },
      "code must be 2–32 uppercase alphanumeric characters",
    ],
    [
      { ...body, code: 5 },
      "code must be 2–32 uppercase alphanumeric characters",
    ],
    [{ ...body, tier: "free" }, TIER_ERROR],
    [{ ...body, ...PAST }, "expiresAt must be a valid future date or null"],
  ])("rejects %j", async (input, error) => {
    const res = await post("/", input);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
  });

  it("creates the code", async () => {
    database.on("INSERT INTO", [{ code: "SPRING26" }]);

    const res = await post("/", { ...body, durationDays: 7 });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true, code: { code: "SPRING26" } });
    expect(statements()[1].values).toEqual(["SPRING26", "pro", 7, null, null]);
  });

  it("refuses a name in use", async () => {
    database.on("SELECT id FROM public.reward_codes", [{ id: 1 }]);

    const res = await post("/", body);

    expect(res.status).toBe(409);
    expect(statements()).toHaveLength(1);
  });
});
