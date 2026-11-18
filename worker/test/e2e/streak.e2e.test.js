/**
 * E2E (Playwright + the real UI): the profile page shows a streak when the streaks API
 * allows it, and nothing when it does not.
 *
 * History (details in uni-plan/notes-automated-testing.md, "E2E test history"):
 * 1. 2026-11-12 red on purpose: no streak on the page yet.
 * 2. 2026-11-12 green: the page shows the streak.
 * 3. 2026-11-18 realigned to the real endpoint (GET /api/insights/streaks/:profileId): the
 *    faked API now answers like the real route (401 without a token, 404 for a denial or an
 *    invalid id, 200 with the streaks) and a second profile covers the denied case.
 *
 * Hermetic, same approach as pwned-password.e2e.test.js: the Vite dev server runs
 * against a dummy Supabase URL and EVERY network call (Supabase and the Worker API)
 * is intercepted with page.route. No real project is touched and no account is used.
 * The logged-in user is a made-up one. The real Worker route and the visibility rule are
 * tested elsewhere (test/insightsRoutes.test.js, insightsService.test.js, test/db); this
 * test is about what the browser does with the answers.
 *
 *   cd worker && npm run test:e2e   (needs Playwright's Chromium: `cd Frontend && npx playwright install chromium`)
 *
 * Lives in worker/test/e2e and is excluded from `npm test` (vitest): it is a node:test file that
 * starts the frontend and a browser, so it runs with its own script and not in the unit-test run.
 */

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  SUPABASE_URL,
  appUrlFor,
  startE2eEnvironment,
} from "./helpers/environment.js";

const PORT = 5198;
const APP = appUrlFor(PORT);
const STORAGE_KEY = "sb-e2e-auth-token"; // supabase-js: sb-<first host label>-auth-token

// How long the test waits for things, in milliseconds.
const PROFILE_LOAD_TIMEOUT_MS = 15_000;
const STREAK_TIMEOUT_MS = 3_000;
const RENDER_AFTER_ANSWER_MS = 500;
const TOKEN_LIFETIME_SECONDS = 3600;

const USER_ID = "00000000-0000-0000-0000-000000000001";
const USERNAME = "e2e_user";
const OTHER_USER_ID = "00000000-0000-0000-0000-000000000002";
const OTHER_USERNAME = "other_user";

// What the streaks endpoint returns for an allowed profile (same shape as the real route).
const STREAKS = {
  current: 3,
  longest: 5,
  lastWatchedOn: "2026-11-11",
  timeZone: "Europe/Berlin",
};

// Same format the real route accepts (hex digits in the usual 8-4-4-4-12 groups).
const UUID_FORMAT =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The made-up logged-in user and its tokens, used both for the session stored in the
// browser and for the replies of the faked Supabase auth endpoints.
const FAKE_USER = {
  id: USER_ID,
  aud: "authenticated",
  role: "authenticated",
  email: "e2e@example.com",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};
const FAKE_TOKENS = {
  access_token: "e2e.access.token",
  refresh_token: "e2e-refresh",
  token_type: "bearer",
  expires_in: TOKEN_LIFETIME_SECONDS,
};

function profileRow({ id, username }) {
  return {
    id,
    username,
    bio: null,
    created_at: "2026-01-01T00:00:00Z",
    is_private: false,
    setting_allow_profile_share: true,
    avatar_type: "none",
    avatar_poster_path: null,
    avatar_upload_path: null,
    banner_favourite_position: null,
    banner_crop: null,
  };
}

// The profiles the faked Supabase knows, by username.
const PROFILES = {
  [USERNAME]: profileRow({ id: USER_ID, username: USERNAME }),
  [OTHER_USERNAME]: profileRow({
    id: OTHER_USER_ID,
    username: OTHER_USERNAME,
  }),
};

// Replies to a faked request with a JSON body. The CORS headers let the browser accept
// answers that come from another address (the faked Supabase).
function replyWithJson(route, status, body) {
  return route.fulfill({
    status,
    contentType: "application/json",
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
    },
    body: JSON.stringify(body),
  });
}

let environment;

before(async () => {
  environment = await startE2eEnvironment({ port: PORT });
});

after(async () => {
  await environment?.stop();
});

// The browser starts already logged in as the made-up user.
async function loginAsFakeUser(context) {
  // Pretend the cookie banner was answered; "declined" => the Supabase session lives in sessionStorage.
  await context.addCookies([
    { name: "cookie_consent", value: "declined", url: APP },
  ]);
  await context.addInitScript(
    ({ key, user, tokens }) => {
      const expiresAtInSeconds =
        Math.floor(Date.now() / 1000) + tokens.expires_in;
      sessionStorage.setItem(
        key,
        JSON.stringify({ ...tokens, expires_at: expiresAtInSeconds, user }),
      );
    },
    { key: STORAGE_KEY, user: FAKE_USER, tokens: FAKE_TOKENS },
  );
}

// The streaks endpoint, answering like the real route (src/routes/insights.js): 401 without a
// bearer token, 404 for an id that is not a UUID or that the viewer may not see (the same answer
// for both), 200 with the streaks otherwise. `allowedProfileIds` stands in for the visibility rule.
function answerStreaks(route, allowedProfileIds) {
  const request = route.request();
  if (!request.headers().authorization?.startsWith("Bearer ")) {
    return replyWithJson(route, 401, { error: "Unauthorized" });
  }
  const profileId = new URL(request.url()).pathname.split("/").pop();
  const isAllowed =
    UUID_FORMAT.test(profileId) &&
    allowedProfileIds.includes(profileId.toLowerCase());
  return isAllowed
    ? replyWithJson(route, 200, STREAKS)
    : replyWithJson(route, 404, { error: "Not found" });
}

// The Worker API: everything answers an empty object, except the streaks endpoint.
async function fakeWorkerApi(page, allowedProfileIds) {
  // Routes registered later win, so the generic stub goes first and the specific one after it.
  await page.route(`${APP}/api/**`, (route) => replyWithJson(route, 200, {}));
  await page.route(`${APP}/api/insights/streaks/*`, (route) =>
    answerStreaks(route, allowedProfileIds),
  );
}

// Supabase: the login checks, the profile row, the tier and empty lists for everything else.
function answerSupabase(route) {
  const request = route.request();
  const { pathname } = new URL(request.url());
  if (request.method() === "OPTIONS") return replyWithJson(route, 204, {});
  if (pathname.endsWith("/auth/v1/user"))
    return replyWithJson(route, 200, FAKE_USER);
  if (pathname.includes("/auth/v1/token"))
    return replyWithJson(route, 200, { ...FAKE_TOKENS, user: FAKE_USER });
  if (pathname.endsWith("/rest/v1/profile")) {
    // .maybeSingle() expects one object, or nothing; the username is in the query (username=eq.<name>)
    const username = new URL(request.url()).searchParams
      .get("username")
      ?.replace("eq.", "");
    return replyWithJson(route, 200, PROFILES[username] ?? null);
  }
  if (/\/rest\/v1\/user_(observe|block)$/.test(pathname))
    return replyWithJson(route, 200, null); // no observe or block row: .maybeSingle() gets nothing
  if (pathname.endsWith("/rest/v1/rpc/get_effective_tier"))
    return replyWithJson(route, 200, "free");
  if (pathname.includes("/rest/v1/")) return replyWithJson(route, 200, []);
  return replyWithJson(route, 200, {});
}

/** Fresh page, logged in as the made-up user, all network mocked; the streaks API allows the given profiles. */
async function newProfilePage({ allowedProfileIds }) {
  const context = await environment.browser.newContext();
  await loginAsFakeUser(context);
  const page = await context.newPage();
  await fakeWorkerApi(page, allowedProfileIds);
  await page.route(`${SUPABASE_URL}/**`, answerSupabase);
  return { page, context };
}

describe("profile page", () => {
  test("shows the current streak of the user's own profile", async () => {
    const { page, context } = await newProfilePage({
      allowedProfileIds: [USER_ID],
    });
    try {
      await page.goto(`${APP}/u/${USERNAME}`);

      // Control check: the profile loaded and is the user's own. "Edit profile" is only rendered then
      // (the username alone is not enough: it also shows in the breadcrumb and in "Profile not found").
      // If this fails, the setup is broken, not the streak.
      await page
        .getByRole("link", { name: "Edit profile" })
        .waitFor({ timeout: PROFILE_LOAD_TIMEOUT_MS });

      // The streak: a "3" in an element with data-testid="streak-current". The faked API only
      // answers 200 to a request with a bearer token and this profile's id, like the real route.
      const streak = page.getByTestId("streak-current");
      await streak.waitFor({ timeout: STREAK_TIMEOUT_MS });
      assert.equal(
        (await streak.textContent()).trim(),
        String(STREAKS.current),
      );
    } finally {
      await context.close();
    }
  });

  test("shows the streak of another user's profile when the API allows it", async () => {
    const { page, context } = await newProfilePage({
      allowedProfileIds: [OTHER_USER_ID],
    });
    try {
      await page.goto(`${APP}/u/${OTHER_USERNAME}`);

      // Control check: it is somebody else's profile ("Observe" is only rendered for those).
      await page
        .getByRole("button", { name: "Observe" })
        .waitFor({ timeout: PROFILE_LOAD_TIMEOUT_MS });

      const streak = page.getByTestId("streak-current");
      await streak.waitFor({ timeout: STREAK_TIMEOUT_MS });
      assert.equal(
        (await streak.textContent()).trim(),
        String(STREAKS.current),
      );
    } finally {
      await context.close();
    }
  });

  test("shows no streak when the API answers 404, and no leftover text", async () => {
    // given: another user's profile that the viewer may not see the streak of (private,
    // blocked or unknown: the API answers 404 for all of them)
    const { page, context } = await newProfilePage({ allowedProfileIds: [] });
    try {
      const streaksAnswer = page.waitForResponse(
        `${APP}/api/insights/streaks/*`,
        { timeout: PROFILE_LOAD_TIMEOUT_MS },
      );
      // when
      await page.goto(`${APP}/u/${OTHER_USERNAME}`);
      await page
        .getByRole("button", { name: "Observe" })
        .waitFor({ timeout: PROFILE_LOAD_TIMEOUT_MS });
      const answer = await streaksAnswer;
      // The answer has really arrived (so "no streak" is not just "not loaded yet"); give the page
      // a moment to render it.
      await page.waitForTimeout(RENDER_AFTER_ANSWER_MS);

      // then
      assert.equal(answer.status(), 404);
      assert.equal(await page.getByTestId("streak-current").count(), 0);
      assert.equal(await page.getByText("Day streak").count(), 0);
      assert.equal(await page.getByText("undefined").count(), 0);
    } finally {
      await context.close();
    }
  });
});
