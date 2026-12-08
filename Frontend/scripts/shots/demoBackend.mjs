// The made-up backend of the screenshot scripts, and what they share: a browser context
// whose Supabase requests never leave the machine, waiting for a page to finish, and
// writing the picture. Content (titles, posters, air dates) still comes live from the
// Worker; the pictures show a demo account, not a real user.
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

// Supabase project the dev server points at (from Frontend/.env) — only used to build the
// session storage key and to intercept requests. No request ever reaches it.
const SUPABASE_REF = "slflrvbmlrpwbndzhsjp";
const SUPABASE_HOST = `https://${SUPABASE_REF}.supabase.co`;
export const UID = "00000000-0000-4000-8000-00000000d3a0";

// Real TMDB ids for the demo account.
const FOLLOWED_SHOWS = [1413, 247718, 4614, 95480, 456, 1416]; // AHS, MobLand, NCIS, Slow Horses, The Simpsons, Grey's
const FOLLOWED_MOVIES = [1400940, 1153576, 1255833, 1234139, 1381071]; // Clayface, Street Fighter, Whalefall, Jailer 2, Godzilla Minus Zero

// Demo ratings: [media_type, tmdb_id, value 1-10]
const RATINGS = [
  ["movie", 335984, 10], ["movie", 603, 10], ["show", 1396, 10], ["movie", 238, 9], ["movie", 496243, 9], ["show", 95396, 9],
  ["movie", 438631, 9], ["movie", 78, 9], ["show", 66732, 8], ["movie", 27205, 8], ["movie", 155, 9], ["show", 94997, 8],
  ["movie", 120, 8], ["movie", 680, 8], ["show", 1399, 7], ["movie", 157336, 9], ["movie", 129, 8], ["show", 100088, 8],
  ["movie", 329865, 7], ["movie", 872585, 8], ["movie", 693134, 8], ["show", 76479, 7], ["movie", 545611, 7], ["movie", 354912, 8],
];
const FAVOURITES = [[1, "movie", 335984], [2, "show", 1396], [3, "movie", 238], [4, "movie", 496243], [5, "show", 95396]];
const WATCHLIST_ITEMS = [
  ["movie", 1234139], ["show", 94997], ["movie", 1400940], ["show", 119051], ["movie", 872585], ["show", 84773],
  ["movie", 438631], ["movie", 1153576], ["show", 76479], ["movie", 693134],
];

export const demoProfile = {
  id: UID, username: "demo", created_at: "2026-02-14T10:00:00Z", role: 0, is_adult: true, is_private: false, bio: "Slow-burn sci-fi, crime dramas and anything with a great soundtrack.",
  avatar_type: "default", avatar_poster_media_type: null, avatar_poster_tmdb_id: null, avatar_poster_path: null, avatar_upload_path: null,
  referral_code: "DEMO1234", date_of_birth: "1990-01-01", setting_display_adult_content: false, setting_show_adult_tab: false,
  setting_blur_nsfw_posters: true, setting_language: "en-US", setting_title_mode: "translated", setting_region: "US",
  setting_watch_regions: ["US"], setting_watch_providers: [], setting_home_row_order: [], setting_home_hidden_rows: [],
  setting_bottom_tab_middle: "search", setting_allow_profile_share: false, email_marketing_opt_in: false, deleted_at: null,
  banner_favourite_position: null, banner_crop: null,
};

export const day = 864e5;
export const REST = {
  profile_favourite: FAVOURITES.map(([position, media_type, tmdb_id]) => ({ position, media_type, tmdb_id })),
  user_rating: RATINGS.map(([media_type, tmdb_id, value], i) => ({
    id: 1000 - i, profile_id: UID, media_type, tmdb_id, value, created_at: new Date(Date.now() - (i * 2 + 1) * day).toISOString(),
    updated_at: new Date(Date.now() - (i * 2 + 1) * day).toISOString(), tmdb_show_id: null, season_number: null, episode_number: null,
  })),
  watchlist: [
    { id: 1, name: "Up next", created_at: new Date(Date.now() - 30 * day).toISOString(), updated_at: new Date().toISOString() },
    { id: 2, name: "Weekend movies", created_at: new Date(Date.now() - 20 * day).toISOString(), updated_at: new Date().toISOString() },
  ],
  watchlist_item: WATCHLIST_ITEMS.map(([media_type, tmdb_id], i) => ({ id: i + 1, watchlist_id: 1, media_type, tmdb_id, watched: false, added_at: new Date(Date.now() - i * day).toISOString() })),
  profile: demoProfile,
  user_followed_shows: FOLLOWED_SHOWS.map((tmdb_id, i) => ({ tmdb_id, created_at: new Date(Date.now() - i * 864e5).toISOString() })),
  user_followed_movies: FOLLOWED_MOVIES.map((tmdb_id, i) => ({ tmdb_id, created_at: new Date(Date.now() - i * 864e5).toISOString() })),
  user_subscriptions: { tier: "pro", expires_at: null, is_early_adopter: false },
};
export const RPC = {
  get_effective_tier: "pro",
  get_unread_notification_count: 0,
  get_observe_counts: { observers: 18, observing: 12 },
  can_view_ratings: true,
  get_notifications: [],
  get_limit_status: { show_count: FOLLOWED_SHOWS.length, movie_count: FOLLOWED_MOVIES.length, show_limit: 100, movie_limit: 100, watchlist_count: 0, watchlist_limit: 10 },
};

// The part of PostgREST's filtering the pages rely on. A fixture row without the filtered
// column passes, so fixtures only need the columns a picture depends on.
function matches(row, params) {
  return [...params].every(([column, filter]) => {
    if (!(column in row)) return true;
    const [operator, ...rest] = filter.split(".");
    const value = rest.join(".");
    if (operator === "eq") return String(row[column]) === value;
    if (operator === "ilike") return String(row[column]).toLowerCase() === value.toLowerCase();
    if (operator === "in") return value.slice(1, -1).split(",").map((item) => item.replace(/^"|"$/g, "")).includes(String(row[column]));
    return true;
  });
}

const demoUser = { id: UID, aud: "authenticated", role: "authenticated", email: "demo@example.com", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };

async function mockSupabase(context, { rest, rpc, user }) {
  await context.route(`${SUPABASE_HOST}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = {
      "access-control-allow-origin": req.headers().origin ?? "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
      "access-control-expose-headers": "content-range",
    };
    const json = (status, body, extra = {}) =>
      route.fulfill({ status, contentType: "application/json", headers: { ...cors, ...extra }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return json(204, {});
    if (url.pathname.endsWith("/auth/v1/user")) return json(200, user);
    if (url.pathname.includes("/auth/v1/token")) return json(200, { access_token: "demo.access.token", refresh_token: "demo", token_type: "bearer", expires_in: 3600, user });
    if (url.pathname.includes("/auth/v1/")) return json(200, {});
    if (url.pathname.includes("/rest/v1/rpc/")) {
      const name = url.pathname.split("/").pop();
      return json(200, rpc[name] ?? null);
    }
    if (url.pathname.includes("/rest/v1/")) {
      const table = url.pathname.split("/").pop();
      const singular = (req.headers().accept ?? "").includes("pgrst.object");
      // A write is answered as if it worked and changes nothing.
      if (req.method() === "POST") {
        const written = [req.postDataJSON()].flat().map((row) => ({ id: 9999, ...row }));
        return json(201, singular ? written[0] : written);
      }
      if (req.method() === "PATCH" || req.method() === "DELETE") return json(200, []);
      const all = [rest[table] ?? []].flat();
      const rows = all.filter((row) => matches(row, url.searchParams)).slice(0, Number(url.searchParams.get("limit") ?? all.length));
      if (singular) {
        if (rows.length) return json(200, rows[0]);
        return json(406, { code: "PGRST116", details: "The result contains 0 rows", hint: null, message: "JSON object requested, multiple (or no) rows returned" });
      }
      return json(200, rows, { "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` });
    }
    return json(200, {});
  });
}

// `rest` and `rpc` replace single tables and functions of the demo account.
export async function newContext(browser, { base, viewport, mobile = false, signedIn = false, rest = {}, rpc = {} }) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: mobile ? 3 : 2,
    isMobile: mobile,
    hasTouch: mobile,
    colorScheme: "dark",
    reducedMotion: "reduce",
  });
  // Answer the cookie banner ("declined" => session lives in sessionStorage).
  await context.addCookies([{ name: "cookie_consent", value: "declined", url: base }]);
  if (signedIn) {
    const tables = { ...REST, ...rest };
    // Share cards take the name from the session, not from the profile table.
    const user = { ...demoUser, user_metadata: { username: [tables.profile].flat()[0].username } };
    await mockSupabase(context, { rest: tables, rpc: { ...RPC, ...rpc }, user });
    // The Worker would refuse the made-up session, so the one signed-in answer the
    // pages need from it is made up too.
    await context.route("**/api/insights/streaks/**", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": base }, body: JSON.stringify({ current: 4, longest: 12, lastWatchedOn: null, timeZone: "Europe/Berlin" }) }));
    await context.addInitScript(({ key, user }) => {
      const exp = Math.floor(Date.now() / 1000) + 3600;
      sessionStorage.setItem(key, JSON.stringify({ access_token: "demo.access.token", refresh_token: "demo", token_type: "bearer", expires_in: 3600, expires_at: exp, user }));
    }, { key: `sb-${SUPABASE_REF}-auth-token`, user });
  }
  return context;
}

export async function settle(page, ms = 1800) {
  await page.waitForLoadState("networkidle").catch(() => {});
  // let the images that are actually on screen finish (offscreen lazy ones never load — don't wait for them)
  await page.evaluate(async () => {
    const vh = window.innerHeight;
    const visible = [...document.images].filter((i) => {
      const r = i.getBoundingClientRect();
      return r.bottom > 0 && r.top < vh && r.width > 0 && !i.complete;
    });
    await Promise.race([
      Promise.all(visible.map((i) => new Promise((r) => { i.onload = i.onerror = r; }))),
      new Promise((r) => setTimeout(r, 6000)),
    ]);
  });
  // hide the floating bug-report button so it doesn't sit on top of every shot
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("button, a")) if (el.textContent?.trim() === "Report a bug") el.style.display = "none";
  });
  await page.waitForTimeout(ms);
}

export async function save(outDir, name, buffer) {
  await mkdir(outDir, { recursive: true });
  const out = await sharp(buffer).webp({ quality: 86, effort: 5 }).toBuffer();
  await writeFile(path.join(outDir, `${name}.webp`), out);
  console.log(`  ${name}.webp  ${(out.length / 1024).toFixed(0)} kB`);
}
