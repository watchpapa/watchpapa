import { describe, it, expect, vi } from "vitest";
import { createInsightsRoutes } from "../src/routes/insights.js";

// Contract for GET /api/insights/streaks/:profileId — decided 2026-11-18:
// - it needs a login: the auth middleware that is passed in decides, and the viewer is c.get("user").id
// - it answers 200 with { current, longest, lastWatchedOn, timeZone } for whatever loadStreaks gives
// - it answers 404 with { error: "Not found" } when loadStreaks gives null, so a denial looks exactly like an unknown profile
// - a profileId that is not a UUID is a 404 and never reaches loadStreaks
// - an error from loadStreaks is not caught here, the global error handler answers 500
// Added 2026-11-18, while writing the tests:
// - loadStreaks is called as loadStreaks(c, { viewerId, profileId }): c carries the request's environment, which the real one needs to reach the database
// - the profileId is passed on in lower case, so an upper-case UUID in the URL still equals the id in the token and a user finds their own streak

const VIEWER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PROFILE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const STREAKS = {
  current: 3,
  longest: 5,
  lastWatchedOn: "2026-11-06",
  timeZone: "Europe/Berlin",
};

// A logged-in viewer, without any token handling: that is the auth middleware's own business.
async function loggedInAs(userId, c, next) {
  c.set("user", { id: userId });
  await next();
}

function buildApp({ loadStreaks, auth = loggedInAs.bind(null, VIEWER_ID) }) {
  return createInsightsRoutes({ auth, loadStreaks });
}

describe("GET /api/insights/streaks/:profileId", () => {
  it("answers 200 with the streaks that loadStreaks gives", async () => {
    // given
    const app = buildApp({ loadStreaks: vi.fn(async () => STREAKS) });
    // when
    const response = await app.request(`/streaks/${PROFILE_ID}`);
    // then
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(STREAKS);
  });

  it("asks for the streak of the profile in the URL, on behalf of the logged-in user", async () => {
    // given
    const loadStreaks = vi.fn(async () => STREAKS);
    const app = buildApp({ loadStreaks });
    // when
    await app.request(`/streaks/${PROFILE_ID}`);
    // then: the viewer comes from the login, never from the URL
    expect(loadStreaks).toHaveBeenCalledWith(expect.anything(), {
      viewerId: VIEWER_ID,
      profileId: PROFILE_ID,
    });
  });

  it("passes the profile id on in lower case", async () => {
    // given: the user opens their own streak with an upper-case id
    const loadStreaks = vi.fn(async () => STREAKS);
    const app = buildApp({ loadStreaks });
    // when
    await app.request(`/streaks/${VIEWER_ID.toUpperCase()}`);
    // then
    expect(loadStreaks).toHaveBeenCalledWith(expect.anything(), {
      viewerId: VIEWER_ID,
      profileId: VIEWER_ID,
    });
  });

  it("answers 404 with a plain error when loadStreaks gives null", async () => {
    // given: not allowed, or not existing, loadStreaks does not say which
    const app = buildApp({ loadStreaks: vi.fn(async () => null) });
    // when
    const response = await app.request(`/streaks/${PROFILE_ID}`);
    // then
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Not found" });
  });

  it.each([
    ["a word", "abc"],
    ["a number", "123"],
    ["a UUID that is one character too short", PROFILE_ID.slice(0, -1)],
    ["a UUID that is one character too long", `${PROFILE_ID}b`],
    ["a UUID with a character that is not hex", PROFILE_ID.replace("b", "g")],
  ])(
    "answers 404 without calling loadStreaks when the id is %s",
    async (_name, profileId) => {
      // given
      const loadStreaks = vi.fn(async () => STREAKS);
      const app = buildApp({ loadStreaks });
      // when
      const response = await app.request(`/streaks/${profileId}`);
      // then
      expect(response.status).toBe(404);
      expect(loadStreaks).not.toHaveBeenCalled();
    },
  );

  it("answers a denial and an invalid id with the same body, so nothing tells them apart", async () => {
    // given
    const app = buildApp({ loadStreaks: vi.fn(async () => null) });
    // when
    const denied = await app.request(`/streaks/${PROFILE_ID}`);
    const invalid = await app.request("/streaks/abc");
    // then
    expect(await invalid.json()).toEqual(await denied.json());
  });

  it("does not run when the auth middleware stops the request", async () => {
    // given: an auth that answers 401, like requireAuth without a token
    const loadStreaks = vi.fn(async () => STREAKS);
    const auth = async (c) => c.json({ error: "Unauthorized" }, 401);
    const app = buildApp({ loadStreaks, auth });
    // when
    const response = await app.request(`/streaks/${PROFILE_ID}`);
    // then
    expect(response.status).toBe(401);
    expect(loadStreaks).not.toHaveBeenCalled();
  });

  it("does not catch an error from loadStreaks, so the global handler answers 500", async () => {
    // given: the database is down
    const loadStreaks = vi.fn(async () => {
      throw new Error("database is down");
    });
    const app = buildApp({ loadStreaks });
    // when
    const response = await app.request(`/streaks/${PROFILE_ID}`);
    // then
    expect(response.status).toBe(500);
  });
});
