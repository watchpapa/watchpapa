import { describe, it, expect, beforeEach } from "vitest";
import { Hono } from "hono";
import { createReferralRoutes } from "../src/routes/referral.js";
import { createReferralRepo } from "../src/referral/repo.js";
import { useReferralCode } from "../src/referral/service.js";
import { mutationRateLimit } from "../src/ratelimit.js";

// Characterization tests for POST /api/referral/use/:code, written 2026-11-21 BEFORE the
// refactoring (Phase 6). They pin what the route does, so that the refactoring (repo,
// service, thin route) can be proven to change nothing.
// Changed 2026-11-21 (Phase 6 step 4d), after the route became a factory: the setup no
// longer replaces modules with vi.mock, it passes fakes in. No test and no assertion changed.
// What the route does:
// - it needs a login and is rate limited per user (the real mutationRateLimit, with a fake binding)
// - the code is upper-cased, then must be 6 to 12 letters or digits, else 400 and no query
// - an unknown code is 404, the caller's own code is 400, a caller who already has a
//   referral is 409; none of these inserts anything
// - otherwise it inserts the referral and only then calls check_and_complete_referral
//   for the caller, and answers 200 { ok: true }
// The real service and the real repo run on a fake `sql`: it answers by the text of the
// statement and records which statements ran, in which order, and with which values.
// The audit middleware is left out (a pass-through): it has its own tests (audit.test.js).

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REFERRER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CODE = "ABC12345";

// The fake database of the current test, set by each test (and reset by beforeEach).
let fakeSql;

// A login without any token handling: a header names the user, no header means 401.
async function loggedInByHeader(c, next) {
  const id = c.req.header("x-test-user");
  if (!id) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  c.set("user", { id, email: "user@example.com" });
  await next();
}

async function noAudit(_c, next) {
  await next();
}

const STATEMENTS = [
  ["find-referrer", "FROM public.profile WHERE referral_code"],
  ["find-referral", "FROM public.referrals WHERE referred_id"],
  ["insert-referral", "INSERT INTO public.referrals"],
  ["complete-referral", "check_and_complete_referral"],
];

function nameOf(text) {
  const match = STATEMENTS.find(([, fragment]) => text.includes(fragment));
  return match ? match[0] : null;
}

// referrer: the row the code lookup finds, or null. existing: the row the "already used"
// lookup finds, or null. insertConflict: the insert finds the user already has a referral and
// inserts nothing, like INSERT ... ON CONFLICT DO NOTHING.
function createFakeSql({
  referrer = null,
  existing = null,
  insertConflict = false,
} = {}) {
  const calls = [];
  const answers = {
    "find-referrer": referrer ? [referrer] : [],
    "find-referral": existing ? [existing] : [],
    "insert-referral": insertConflict ? [] : [{ id: 1 }],
  };
  const sql = async (strings, ...values) => {
    const name = nameOf(strings.join("?").replace(/\s+/g, " "));
    // The audit row is written by the middleware, it is not what these tests are about.
    if (name === null) {
      return [];
    }
    calls.push({ name, values });
    return answers[name] ?? [];
  };
  sql.end = async () => {};
  sql.calls = calls;
  return sql;
}

const app = new Hono();
app.route(
  "/api/referral",
  createReferralRoutes({
    auth: loggedInByHeader,
    rateLimit: mutationRateLimit,
    audit: noAudit,
    // The real rules on the real repo, over the fake database of the current test.
    useCode: (_c, { userId, code }) =>
      useReferralCode({ repo: createReferralRepo(fakeSql), userId, code }),
  }),
);

const executionCtx = { waitUntil: () => {}, passThroughOnException: () => {} };
const allowedByRateLimit = {
  RL_MUTATION: { limit: async () => ({ success: true }) },
};
const refusedByRateLimit = {
  RL_MUTATION: { limit: async () => ({ success: false }) },
};

function useCode(code, { userId = USER_ID, env = allowedByRateLimit } = {}) {
  const headers = userId ? { "x-test-user": userId } : {};
  return app.request(
    `/api/referral/use/${code}`,
    { method: "POST", headers },
    env,
    executionCtx,
  );
}

function statementsRun() {
  return fakeSql.calls.map((call) => call.name);
}

beforeEach(() => {
  fakeSql = createFakeSql();
});

describe("POST /api/referral/use/:code", () => {
  it("answers 401 without a login and runs no statement", async () => {
    // given: no user header
    // when
    const response = await useCode(CODE, { userId: null });
    // then
    expect(response.status).toBe(401);
    expect(statementsRun()).toEqual([]);
  });

  it("answers 429 when the rate limit refuses, and runs no statement", async () => {
    // given
    fakeSql = createFakeSql({ referrer: { id: REFERRER_ID } });
    // when
    const response = await useCode(CODE, { env: refusedByRateLimit });
    // then
    expect(response.status).toBe(429);
    expect(statementsRun()).toEqual([]);
  });

  it.each([
    ["too short (5 characters)", "ABC12"],
    ["too long (13 characters)", "ABCDEFGHIJKLM"],
    ["not only letters and digits", "ABC-1234"],
  ])(
    "answers 400 and runs no statement when the code is %s",
    async (_name, code) => {
      // given
      fakeSql = createFakeSql({ referrer: { id: REFERRER_ID } });
      // when
      const response = await useCode(code);
      // then
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "Invalid referral code format",
      });
      expect(statementsRun()).toEqual([]);
    },
  );

  it("looks the code up in upper case", async () => {
    // given
    fakeSql = createFakeSql({ referrer: { id: REFERRER_ID } });
    // when
    await useCode("abc12345");
    // then
    expect(fakeSql.calls[0]).toEqual({
      name: "find-referrer",
      values: [CODE],
    });
  });

  it("answers 404 when no profile has the code, and inserts nothing", async () => {
    // given: the default fake finds no referrer
    // when
    const response = await useCode(CODE);
    // then
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Referral code not found" });
    expect(statementsRun()).toEqual(["find-referrer"]);
  });

  it("answers 400 when the code is the caller's own, and inserts nothing", async () => {
    // given: the code belongs to the caller
    fakeSql = createFakeSql({ referrer: { id: USER_ID } });
    // when
    const response = await useCode(CODE);
    // then
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "You cannot use your own referral code",
    });
    expect(statementsRun()).toEqual(["find-referrer"]);
  });

  it("answers 409 when the caller already used a code, and inserts nothing", async () => {
    // given
    fakeSql = createFakeSql({
      referrer: { id: REFERRER_ID },
      existing: { id: 7 },
    });
    // when
    const response = await useCode(CODE);
    // then
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "You have already used a referral code",
    });
    expect(statementsRun()).toEqual(["find-referrer", "find-referral"]);
  });

  it("answers 200 and inserts the referral of the referrer and the caller", async () => {
    // given
    fakeSql = createFakeSql({ referrer: { id: REFERRER_ID } });
    // when
    const response = await useCode(CODE);
    // then
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    const insert = fakeSql.calls.find(
      (call) => call.name === "insert-referral",
    );
    expect(insert.values).toEqual([REFERRER_ID, USER_ID]);
  });

  it("completes the referral of the caller only after the insert", async () => {
    // given
    fakeSql = createFakeSql({ referrer: { id: REFERRER_ID } });
    // when
    await useCode(CODE);
    // then: the order matters, completing looks for the row the insert creates
    expect(statementsRun()).toEqual([
      "find-referrer",
      "find-referral",
      "insert-referral",
      "complete-referral",
    ]);
    expect(fakeSql.calls[3].values).toEqual([USER_ID]);
  });

  // Added 2026-11-21 (Phase 6, race check), changed the same day by the race fix. Two requests of
  // one user at the same time both pass the "already used" check; the insert of the second finds
  // the user already has a referral (test/db/referralRace.test.js and referralRepo.test.js show
  // it on a real database). It used to end as a 500 (known bug, pinned here before the fix); the
  // rule says 409, and that is what it answers now.
  it("answers 409 and does not complete when another request got in between", async () => {
    // given: the check found nothing, but the insert finds the user already has a referral
    fakeSql = createFakeSql({
      referrer: { id: REFERRER_ID },
      insertConflict: true,
    });
    // when
    const response = await useCode(CODE);
    // then
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "You have already used a referral code",
    });
    expect(statementsRun()).toEqual([
      "find-referrer",
      "find-referral",
      "insert-referral",
    ]);
  });
});
