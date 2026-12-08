import { describe, it, expect, vi, beforeEach } from "vitest";
import { stats } from "../src/routes/admin/stats.js";
import { referrals } from "../src/routes/admin/referrals.js";
import { auditLog } from "../src/routes/admin/auditLog.js";
import { fakeSql } from "./helpers/fakeSql.js";
import { send } from "./helpers/request.js";

const current = vi.hoisted(() => ({ database: null }));
vi.mock("postgres", () => ({ default: () => current.database.sql }));

let database;

beforeEach(() => {
  database = current.database = fakeSql();
});

const UUID = "11111111-1111-1111-1111-111111111111";

// Contract for the statistics:
// - early adopters: how many of the 5000 places are taken
// - plans: users per effective plan and the total
// - activity: row counts under camelCase names
describe("statistics", () => {
  it.each([
    [12, 4988, false],
    [5000, 0, true],
    [5001, 0, true],
  ])("reports %i early adopters", async (count, remaining, isFull) => {
    database.on("is_early_adopter = true", [{ count }]);

    const res = await send(stats, "/early-adopters");

    expect(await res.json()).toEqual({
      count,
      capacity: 5000,
      remaining,
      is_full: isFull,
    });
  });

  it("pages the early adopters", async () => {
    database.on("SELECT au.id", [{ id: "a" }]);
    database.on("COUNT(*)::int AS total", [{ total: 21 }]);

    const res = await send(stats, "/early-adopters/list?page=3&limit=10");

    expect(await res.json()).toEqual({
      list: [{ id: "a" }],
      total: 21,
      page: 3,
      limit: 10,
    });
    expect(database.queries[0].values).toEqual([10, 20]);
  });

  it("adds up the plans", async () => {
    const tiers = [
      { tier: "free", count: 5 },
      { tier: "pro", count: 2 },
    ];
    database.on("GROUP BY 1", tiers);

    const res = await send(stats, "/tiers");

    expect(await res.json()).toEqual({ tiers, total: 7 });
  });

  it("counts the activity", async () => {
    database.on("AS ratings", [
      {
        ratings: 1,
        watchlist_items: 2,
        watchlists: 3,
        followed_movies: 4,
        followed_shows: 5,
        favourites: 6,
        profiles: 7,
      },
    ]);

    const res = await send(stats, "/catalog");

    expect(await res.json()).toEqual({
      activity: {
        profiles: 7,
        ratings: 1,
        watchlistItems: 2,
        watchlists: 3,
        followedMovies: 4,
        followedShows: 5,
        favourites: 6,
      },
    });
  });
});

// Contract for GET /leaderboard: totals per status and the top referrers.
describe("referral leaderboard", () => {
  it("answers summary and leaderboard", async () => {
    database.on("FROM public.referrals", [{ total: 4 }]);
    database.on("GROUP BY r.referrer_id", [{ referrer_id: "a" }]);

    const res = await send(referrals, "/leaderboard");

    expect(await res.json()).toEqual({
      summary: { total: 4 },
      leaderboard: [{ referrer_id: "a" }],
    });
  });
});

// Contract for the audit log:
// - the filters that are given are joined with AND; text filters need 2
//   characters; page and limit are clamped
// - an unknown action or source, or a user id that is no UUID, is 400
describe.each([
  { path: "/", table: "public.audit_events" },
  { path: "/auth", table: "auth.audit_log_entries" },
])("audit log GET $path", ({ path, table }) => {
  beforeEach(() => database.on("COUNT(*)", [{ total: 1 }]));

  it("lists everything without filters", async () => {
    const res = await send(auditLog, path);

    expect(await res.json()).toEqual({
      events: [],
      total: 1,
      page: 1,
      limit: 50,
    });
    expect(database.queries[0].text).toContain(table);
    expect(database.queries[0].text).not.toContain("WHERE");
    expect(database.queries[0].values).toEqual([50, 0]);
  });

  it("ignores text filters of one character", async () => {
    await send(auditLog, `${path}?email=a&path=b`);

    expect(database.queries[0].text).not.toContain("WHERE");
  });

  it("joins the filters", async () => {
    await send(auditLog, `${path}?email=ab&from=2026-01-01&to=2026-02-01`);

    const [list, count] = database.queries;
    expect(list.text).toMatch(/WHERE .*ILIKE .* AND .*>= \? AND .*<= \?/);
    expect(list.values).toContain("%ab%");
    expect(count.values).toEqual(list.values.slice(0, -2));
  });
});

describe("audit log filters", () => {
  it.each([
    ["/?action=nope", 'Unknown action "nope"'],
    ["/?source=nope", 'Unknown source "nope"'],
    ["/?user_id=1", "user_id must be a UUID"],
    ["/?target_user_id=1", "target_user_id must be a UUID"],
    ["/auth?action=nope", 'Unknown auth action "nope"'],
  ])("rejects %s", async (path, error) => {
    const res = await send(auditLog, path);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
    expect(database.queries).toEqual([]);
  });

  it("matches a user as actor or target", async () => {
    database.on("COUNT(*)", [{ total: 0 }]);

    await send(
      auditLog,
      `/?user_id=${UUID}&target_user_id=${UUID}&path=api&source=worker&action=rewards`,
    );

    const [list] = database.queries;
    expect(list.values.slice(0, -2)).toEqual([
      "rewards",
      UUID,
      UUID,
      UUID,
      "%api%",
      "worker",
    ]);
  });

  it("names the actions for the filter menu", async () => {
    const res = await send(auditLog, "/actions");

    const body = await res.json();
    expect(Object.keys(body)).toEqual([
      "groups",
      "actions",
      "sources",
      "authActions",
    ]);
    expect(body.authActions).toContain("login");
  });
});
