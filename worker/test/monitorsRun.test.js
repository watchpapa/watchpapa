import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { runMonitors } from "../src/monitors.js";

// The database driver, the network and the edge cache are replaced.
const database = vi.hoisted(() => ({ sql: null }));
vi.mock("postgres", () => ({ default: () => database.sql }));

const NOW = Date.UTC(2026, 9, 20, 10, 30, 45);

const ENV = {
  ALERT_WEBHOOK_URL: "https://hooks.test/abc",
  CF_ANALYTICS_TOKEN: "token",
  CF_ZONE_ID: "zone-1",
  HYPERDRIVE: {},
};

const QUIET_ZONE = { agents: [], apiToday: [], htmlToday: [], errors: [] };

let sent;
let queries;
let signupWindow;
let isClosed;

function stubNetwork(zone) {
  vi.stubGlobal("fetch", async (url, init) => {
    const body = JSON.parse(init.body);
    if (url === ENV.ALERT_WEBHOOK_URL) {
      sent.push(body.content);
      return new Response("");
    }
    queries.push(body.query);
    return Response.json({ data: { viewer: { zones: [zone] } } });
  });
}

function useDatabase(rows) {
  const sql = async (_, ...values) => {
    signupWindow = values;
    return rows;
  };
  sql.end = async () => {
    isClosed = true;
  };
  database.sql = sql;
}

beforeEach(() => {
  sent = [];
  queries = [];
  signupWindow = null;
  isClosed = false;
  const stored = new Set();
  vi.stubGlobal("caches", {
    default: {
      match: async (request) => stored.has(request.url) || undefined,
      put: async (request) => stored.add(request.url),
    },
  });
  stubNetwork(QUIET_ZONE);
  useDatabase([]);
});

afterEach(() => vi.unstubAllGlobals());

// Contract for runMonitors(env, now):
// - without a webhook nothing runs
// - one analytics query serves the traffic, quota and error checks; each posts
//   only over its threshold, and only once while remembered
// - new registrations of the previous full 10 minutes are posted
// - a failing monitor is logged and does not stop the other
describe("runMonitors", () => {
  it("does nothing without a webhook", async () => {
    await runMonitors({ ...ENV, ALERT_WEBHOOK_URL: "" }, NOW);

    expect(queries).toEqual([]);
    expect(signupWindow).toBeNull();
  });

  it("stays silent when everything is quiet", async () => {
    await runMonitors(ENV, NOW);

    expect(queries).toHaveLength(1);
    expect(sent).toEqual([]);
  });

  it("asks for the last 15 minutes and the UTC day of the zone", async () => {
    await runMonitors(ENV, NOW);

    expect(queries[0]).toContain('zoneTag:"zone-1"');
    expect(queries[0]).toContain('datetime_geq:"2026-10-20T10:15:45.000Z"');
    expect(queries[0]).toContain('datetime_geq:"2026-10-20T00:00:00.000Z"');
    expect(queries[0]).toContain('datetime_leq:"2026-10-20T10:30:45.000Z"');
  });

  it.each([
    [
      "a user agent over the default 1500",
      { agents: [{ count: 1500, dimensions: { userAgent: "XBot" } }] },
      "traffic spike",
    ],
    [
      "usage over the default 50,000",
      { apiToday: [{ count: 49_370 }] },
      "crossed 50,000",
    ],
    [
      "15 server errors by default",
      { errors: [{ count: 15, dimensions: { edgeResponseStatus: 500 } }] },
      "15 5xx",
    ],
  ])("alerts once about %s", async (_, zone, words) => {
    stubNetwork({ ...QUIET_ZONE, ...zone });

    await runMonitors(ENV, NOW);
    await runMonitors(ENV, NOW);

    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain(words);
  });

  it("uses the thresholds from the vars", async () => {
    stubNetwork({
      ...QUIET_ZONE,
      agents: [{ count: 5, dimensions: { userAgent: "XBot" } }],
      apiToday: [{ count: 10 }],
      errors: [{ count: 2, dimensions: { edgeResponseStatus: 502 } }],
    });

    await runMonitors(
      {
        ...ENV,
        TRAFFIC_ALERT_THRESHOLD: "5",
        QUOTA_ALERT_LEVELS: "10",
        ERROR_ALERT_THRESHOLD: "2",
      },
      NOW,
    );

    expect(sent).toHaveLength(3);
  });

  it("skips analytics without a token or zone", async () => {
    await runMonitors({ ...ENV, CF_ANALYTICS_TOKEN: "" }, NOW);

    expect(queries).toEqual([]);
  });

  it("posts the registrations of the previous 10 minutes", async () => {
    useDatabase([
      { username: "alice", provider: "email", window_count: 1, total: 9 },
    ]);

    await runMonitors(ENV, NOW);

    expect(signupWindow).toEqual([
      "2026-10-20T10:20:00.000Z",
      "2026-10-20T10:30:00.000Z",
    ]);
    expect(sent[0]).toContain("alice via email");
    expect(isClosed).toBe(true);
  });

  it("logs a failing monitor and still runs the other", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("", { status: 500 }));

    await runMonitors(ENV, NOW);

    expect(log).toHaveBeenCalledWith("[MONITORS]", "analytics HTTP 500");
    expect(signupWindow).not.toBeNull();
    log.mockRestore();
  });
});
