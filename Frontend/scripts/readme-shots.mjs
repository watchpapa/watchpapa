#!/usr/bin/env node
// Regenerates the screenshots used in the root README.
//
//   cd Frontend
//   VITE_API_BASE_URL=https://api.watchpapa.tv npx vite --port 5173 &     # dev server against the live API
//   node scripts/readme-shots.mjs [--base http://localhost:5173] [--out ../Documentation/images/readme] [--only home,calendar]
//
// Two kinds of shot:
//   * public  — real pages, signed out, live TMDB data through the production Worker (read-only).
//   * demo    — signed-in screens of a made-up account (scripts/shots/demoBackend.mjs).
//               NOTHING is written to or read from the real database.
//
// The dev server must run on localhost:5173 or :4173 (the Worker's CORS allow-list). Output is WebP
// via sharp (a devDependency), which keeps the README light.

import { chromium } from "playwright";
import path from "node:path";
import { newContext, save, settle } from "./shots/demoBackend.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (a.startsWith("--")) acc.push([a.slice(2), arr[i + 1]?.startsWith("--") || arr[i + 1] === undefined ? "true" : arr[i + 1]]);
    return acc;
  }, []),
);
const BASE = args.base ?? "http://localhost:5173";
const OUT = path.resolve(args.out ?? "../Documentation/images/readme");
const ONLY = args.only ? new Set(args.only.split(",")) : null;

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

// ── shot definitions ────────────────────────────────────────────────────────────
// Each: { name, kind, viewport, mobile?, path, prepare?(page), fullPage?, clip? }
const SHOTS = [
  { name: "home", kind: "public", viewport: DESKTOP, path: "/" },
  { name: "movie", kind: "public", viewport: { width: 1440, height: 1130 }, path: "/movies/603", prepare: (p) => p.selectOption("select", "US").then(() => p.waitForTimeout(600)) },
  { name: "search", kind: "public", viewport: DESKTOP, path: "/search?q=blade%20runner" },
  { name: "mobile-home", kind: "public", viewport: PHONE, mobile: true, path: "/" },
  { name: "mobile-movie", kind: "public", viewport: PHONE, mobile: true, path: "/movies/603" },
  { name: "calendar", kind: "demo", viewport: DESKTOP, path: "/calendar" },
  { name: "mobile-calendar", kind: "demo", viewport: PHONE, mobile: true, path: "/calendar" },
  { name: "profile", kind: "demo", viewport: { width: 1440, height: 1130 }, path: "/u/demo" },
  { name: "watchlists", kind: "demo", viewport: { width: 1440, height: 760 }, path: "/watchlists" },
];

const browser = await chromium.launch();
const contexts = {};
for (const shot of SHOTS) {
  if (ONLY && !ONLY.has(shot.name)) continue;
  const ckey = `${shot.kind}-${shot.mobile ? "m" : "d"}`;
  contexts[ckey] ??= await newContext(browser, { base: BASE, viewport: shot.viewport, mobile: shot.mobile, signedIn: shot.kind === "demo" });
  const page = await contexts[ckey].newPage();
  await page.setViewportSize(shot.viewport); // contexts are shared per kind, so size each page itself
  try {
    await page.goto(`${BASE}${shot.path}`, { waitUntil: "domcontentloaded" });
    await settle(page);
    if (shot.prepare) await shot.prepare(page);
    await save(OUT, shot.name, await page.screenshot({ fullPage: shot.fullPage ?? false, clip: shot.clip }));
  } catch (err) {
    console.error(`  ${shot.name}: FAILED — ${err.message}`);
  } finally {
    await page.close();
  }
}
await browser.close();
