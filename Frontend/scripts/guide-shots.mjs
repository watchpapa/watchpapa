#!/usr/bin/env node
// Regenerates the screenshots of the guides (Documentation/images/*.webp).
//
//   cd Frontend
//   VITE_API_BASE_URL=https://api.watchpapa.tv npx vite --port 5173 &
//   node scripts/guide-shots.mjs [--only howto-rate-1-panel,tutorial-rate-1-panel]
//
// Signed-in pictures use a made-up account (scripts/shots/demoBackend.mjs): nothing is
// written to or read from the real database. Releases and calendars follow today's
// date, so check the months named in the guides' captions after a new run.

import { chromium } from "playwright";
import path from "node:path";
import { REST, UID, day, demoProfile, newContext, save, settle } from "./shots/demoBackend.mjs";

const flag = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? null : process.argv[at + 1];
};
const BASE = flag("base") ?? "http://localhost:5173";
const OUT = path.resolve(flag("out") ?? "../Documentation/images");
const ONLY = flag("only") ? new Set(flag("only").split(",")) : null;

const WIDE = { width: 1280, height: 800 };
const TALL = { width: 1280, height: 1600 };
// Room left around a cropped part of a page.
const MARGIN = 20;

const MATRIX = 603;
const SIMPSONS = 456;
const GREYS = 1416;
const MOBLAND = 247718;

const alex = {
  ...demoProfile,
  username: "alex",
  referral_code: "ALEX7Q2K",
  setting_allow_profile_share: true,
  setting_watch_regions: ["US", "GB"],
  // With a country set, "Coming soon" also lists re-releases under their old dates.
  setting_region: null,
};
const jo = { ...demoProfile, id: "00000000-0000-4000-8000-00000000d3a1", username: "cinephile_jo", bio: "Slow cinema and long shows." };

const daysAgo = (count) => new Date(Date.now() - count * day).toISOString();
const follows = (...ids) => ids.map((tmdb_id, index) => ({ tmdb_id, created_at: daysAgo(index + 1) }));
const onList = (...titles) => titles.map(([media_type, tmdb_id], index) => ({ id: index + 1, watchlist_id: 1, media_type, tmdb_id, watched: false, added_at: daysAgo(index) }));
const watched = (...ago) => ago.map((count, index) => ({ id: index + 1, profile_id: UID, media_type: "movie", tmdb_id: MATRIX, watched_at: daysAgo(count).slice(0, 10) }));
const myRatings = REST.user_rating.filter((rating) => rating.tmdb_id !== MATRIX);
const matrixRating = (value) => [...myRatings, { id: 1, profile_id: UID, media_type: "movie", tmdb_id: MATRIX, value, created_at: daysAgo(0), updated_at: daysAgo(0) }];
const defaultList = [{ id: 1, name: "My Watchlist", created_at: daysAgo(30), updated_at: daysAgo(1) }];

const account = (rest = {}) => ({ profile: [alex, jo], watch_log: [], user_followed_shows: [], user_followed_movies: [], ...rest });
const unrated = (rest = {}) => account({ user_rating: myRatings, watchlist: defaultList, watchlist_item: [], ...rest });

// ── What to photograph ────────────────────────────────────────────────────────

const activityPanel = (page) => page.locator('section[aria-label="Your activity"]');

// The smallest rectangle around the given parts, with a margin, inside the window.
async function around(page, ...parts) {
  await parts[0].evaluate((element) => element.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(500);
  const boxes = await Promise.all(parts.map((part) => part.boundingBox()));
  const { width, height } = page.viewportSize();
  const left = Math.max(0, Math.min(...boxes.map((box) => box.x)) - MARGIN);
  const top = Math.max(0, Math.min(...boxes.map((box) => box.y)) - MARGIN);
  const right = Math.min(width, Math.max(...boxes.map((box) => box.x + box.width)) + MARGIN);
  const bottom = Math.min(height, Math.max(...boxes.map((box) => box.y + box.height)) + MARGIN);
  return page.screenshot({ clip: { x: left, y: top, width: right - left, height: bottom - top } });
}

// As `around`, for parts whose margin would catch slivers of the next column: everything
// else on the page is made invisible first, which keeps the layout.
async function alone(page, ...parts) {
  const kept = await Promise.all(parts.map((part) => part.elementHandle()));
  await page.evaluate((elements) => {
    const path = new Set();
    for (const element of elements) for (let node = element; node; node = node.parentElement) path.add(node);
    for (const node of path) {
      if (elements.includes(node)) continue;
      for (const child of node.children) if (!path.has(child)) child.style.visibility = "hidden";
    }
  }, kept);
  return around(page, ...parts);
}

const top = (height) => (page) => page.screenshot({ clip: { x: 0, y: 0, width: page.viewportSize().width, height } });
const crop = (selector) => (page) => around(page, page.locator(selector));
const panel = (page) => around(page, activityPanel(page));

async function monthsBack(page, count) {
  for (let step = 0; step < count; step++) {
    await page.getByRole("button", { name: "Previous month" }).click();
  }
  // Away from the button, so it is not photographed hovered.
  await page.mouse.move(0, 0);
  await settle(page);
}

async function openShare(page, previewAlt) {
  await page.getByRole("button", { name: "Share", exact: true }).first().click();
  await page.getByRole("img", { name: previewAlt }).waitFor({ timeout: 30000 });
  await settle(page);
}

const SHOTS = [
  { name: "watchpapa-home", path: "/", viewport: { width: 1440, height: 900 }, signedOut: true },
  { name: "watchpapa-movie", path: `/movies/${MATRIX}`, viewport: { width: 1440, height: 1130 }, signedOut: true, prepare: (p) => p.locator("select", { has: p.locator('option[value="US"]') }).selectOption("US").then(() => settle(p)) },
  { name: "watchpapa-search", path: "/search?q=blade%20runner", viewport: { width: 1440, height: 900 }, signedOut: true },
  { name: "watchpapa-calendar", path: "/calendar", viewport: { width: 1440, height: 900 }, rest: { profile: [alex, jo] }, prepare: (p) => monthsBack(p, 2) },

  {
    name: "howto-register-1-account",
    path: "/register",
    viewport: WIDE,
    signedOut: true,
    prepare: async (p) => {
      await p.locator('input[type="email"]').fill("alex@example.com");
      const passwords = p.locator('input[type="password"]');
      for (const index of [0, 1]) await passwords.nth(index).fill("Example-Passw0rd!");
      await settle(p, 600);
    },
    take: (p) => around(p, p.getByRole("heading", { level: 1 }), p.locator("form")),
  },
  { name: "howto-register-4-home", path: "/", viewport: WIDE, rest: account(), take: top(560) },

  {
    name: "tutorial-follow-1-search",
    path: "/",
    viewport: WIDE,
    rest: account(),
    prepare: async (p) => {
      await p.getByPlaceholder(/Search titles/).first().fill("The Simpsons");
      await settle(p);
    },
    take: top(460),
  },
  { name: "tutorial-follow-2-show-page", path: `/shows/${SIMPSONS}`, viewport: WIDE, rest: account(), take: top(640) },
  { name: "tutorial-follow-3-following", path: `/shows/${SIMPSONS}`, viewport: WIDE, rest: account({ user_followed_shows: follows(SIMPSONS) }), take: top(640) },
  { name: "tutorial-follow-4-calendar", path: "/calendar", viewport: WIDE, rest: account({ user_followed_shows: follows(SIMPSONS) }) },
  {
    name: "tutorial-watchlist-1-added",
    path: `/movies/${MATRIX}`,
    viewport: WIDE,
    rest: unrated(),
    prepare: async (p) => {
      await activityPanel(p).getByRole("button", { name: /Watchlist/ }).click();
      await p.getByText("on your watchlist").waitFor();
      await p.waitForTimeout(600);
    },
    take: (p) => alone(p, activityPanel(p), p.locator('[aria-label="Watchlists"]')),
  },
  { name: "tutorial-rate-1-panel", path: `/movies/${MATRIX}`, viewport: TALL, rest: unrated({ watchlist_item: onList(["movie", MATRIX]) }), take: panel },
  { name: "tutorial-rate-3-rated", path: `/movies/${MATRIX}`, viewport: TALL, rest: unrated({ user_rating: matrixRating(7), watch_log: watched(0) }), take: panel },

  { name: "howto-follow-2-show-page", path: `/shows/${GREYS}`, viewport: WIDE, rest: account(), take: top(640) },
  { name: "howto-follow-4-calendar", path: "/calendar", viewport: WIDE, rest: account({ user_followed_shows: follows(MOBLAND, GREYS) }), prepare: (p) => monthsBack(p, 2) },
  { name: "howto-rate-1-panel", path: `/movies/${MATRIX}`, viewport: TALL, rest: unrated(), take: panel },
  {
    name: "howto-rate-4-diary",
    path: `/movies/${MATRIX}`,
    viewport: WIDE,
    rest: unrated({ watch_log: watched(0, 8) }),
    prepare: async (p) => {
      await activityPanel(p).getByRole("button", { name: /Watched/ }).click();
      await p.waitForTimeout(600);
    },
    take: (p) => alone(p, activityPanel(p), p.locator('[aria-label="Rewatch diary"]')),
  },
  {
    name: "howto-watchlist-2-page",
    path: "/watchlists",
    viewport: { width: 1280, height: 560 },
    // Rated titles leave a watchlist, so the account has rated nothing here.
    rest: account({ user_rating: [], watchlist: [{ ...defaultList[0], name: "Weekend picks" }], watchlist_item: onList(["show", 95396], ["movie", 27205], ["movie", 157336]) }),
  },

  {
    name: "howto-profile-1-avatar",
    path: "/profile/edit",
    viewport: TALL,
    rest: account({ profile: [{ ...alex, avatar_type: "poster", avatar_poster_media_type: "movie", avatar_poster_tmdb_id: MATRIX, avatar_poster_path: "/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg" }] }),
    take: crop("section#avatar"),
  },
  { name: "howto-profile-3-favourites", path: "/profile/edit", viewport: TALL, rest: account({ profile_favourite: REST.profile_favourite.slice(0, 3) }), take: crop("section#favourites") },

  { name: "howto-observe-2-profile", path: "/u/cinephile_jo", viewport: WIDE, rest: account(), take: top(600) },
  {
    name: "howto-privacy-1-section",
    path: "/settings",
    viewport: TALL,
    rest: account({ user_block: [{ blocker_id: UID, blocked_id: "00000000-0000-4000-8000-00000000d3a2", created_at: daysAgo(9), blocked: { id: "00000000-0000-4000-8000-00000000d3a2", username: "sam_reviews" } }] }),
    take: crop("section#privacy"),
  },
  { name: "howto-rewards-1-section", path: "/settings", viewport: TALL, rest: account({ user_subscriptions: { tier: "free", expires_at: null, is_early_adopter: false } }), rpc: { get_effective_tier: "free" }, take: crop("section#plan") },
  { name: "howto-homepage-1-rows", path: "/settings", viewport: TALL, rest: account(), take: crop("section#home") },
  { name: "howto-share-1-movie", path: `/movies/${MATRIX}`, viewport: WIDE, rest: unrated({ user_rating: matrixRating(9) }), prepare: (p) => openShare(p, /preview/i) },
  { name: "howto-share-2-profile", path: "/u/alex", viewport: WIDE, rest: account({ profile_favourite: REST.profile_favourite.slice(0, 3) }), prepare: (p) => openShare(p, "Profile card preview") },

  { name: "howto-stream-1-panel", path: `/movies/${MATRIX}`, viewport: TALL, rest: account(), take: (p) => around(p, p.locator("section", { has: p.getByRole("heading", { name: "Where to watch" }) }).last()) },
  { name: "howto-recommend-1-row", path: "/", viewport: TALL, rest: account(), take: (p) => around(p, p.locator("section", { has: p.getByRole("heading", { name: /Suggested for you/i }) }).last()) },
];

const browser = await chromium.launch();
let failures = 0;
for (const shot of SHOTS) {
  if (ONLY && !ONLY.has(shot.name)) continue;
  const context = await newContext(browser, { base: BASE, viewport: shot.viewport, signedIn: !shot.signedOut, rest: shot.rest, rpc: shot.rpc });
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}${shot.path}`, { waitUntil: "domcontentloaded" });
    await settle(page);
    await shot.prepare?.(page);
    await save(OUT, shot.name, await (shot.take ? shot.take(page) : page.screenshot()));
  } catch (error) {
    failures++;
    console.error(`  ${shot.name}: FAILED: ${error.message.split("\n")[0]}`);
  } finally {
    await context.close();
  }
}
await browser.close();
process.exitCode = failures ? 1 : 0;
