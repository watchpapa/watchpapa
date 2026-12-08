import { describe, it, expect, vi, afterEach } from "vitest";
import worker from "../src/index.js";
import { fakeTmdb, TMDB_ENV } from "./helpers/fakeTmdb.js";

const ran = vi.hoisted(() => ({ jobs: [] }));
vi.mock("../src/cron.js", () => ({
  runImportTick: async () => ran.jobs.push("import"),
  kickstartJob: async () => {},
}));
vi.mock("../src/monitors.js", () => ({
  runMonitors: async () => ran.jobs.push("monitors"),
  shouldRunMonitors: (time) => time === 0,
}));

const env = { ...TMDB_ENV, ALLOWED_ORIGINS: "https://watchpapa.tv" };

const request = (path, init) =>
  worker.fetch(new Request(`https://api.test${path}`, init), env, {
    waitUntil: () => {},
    passThroughOnException: () => {},
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Contract for the app:
// - only listed origins get CORS headers; security headers are always set
// - unknown paths are 404, a TMDB failure 502 (404 stays 404), anything else
//   500 without details
// - every cron tick runs the import; some also run the monitors
describe("app", () => {
  it("answers the health check with security headers", async () => {
    const res = await request("/health");

    expect(await res.json()).toEqual({ status: "ok" });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it.each([
    ["https://watchpapa.tv", "https://watchpapa.tv"],
    ["https://evil.test", null],
  ])("treats the origin %s", async (origin, allowed) => {
    const res = await request("/health", { headers: { origin } });

    expect(res.headers.get("access-control-allow-origin") || null).toBe(
      allowed,
    );
  });

  it.each([
    "/api/content/adult/categories",
    "/api/meta?path=/",
    "/sitemap.xml",
  ])("mounts %s", async (path) => {
    const res = await request(path);

    expect(res.status).toBe(200);
  });

  it.each(["/api/rewards/claim", "/api/import/jobs", "/api/referral/use/ABC"])(
    "asks for a sign-in on %s",
    async (path) => {
      const res = await request(path, { method: "POST" });

      expect(res.status).toBe(401);
    },
  );

  it("answers 404 for an unknown path", async () => {
    const res = await request("/nope");

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });

  it.each([
    [404, 404],
    [401, 502],
  ])("answers TMDB's %i with %i", async (upstream, status) => {
    fakeTmdb({ "/3/movie/5": upstream });

    const res = await request("/api/content/movie/5");

    expect(res.status).toBe(status);
  });

  it("gives no details about an unexpected error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => {
      throw new Error("secret detail");
    });

    const res = await request("/api/content/movie/5");

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal server error" });
  });

  it.each([
    [0, ["import", "monitors"]],
    [60_000, ["import"]],
  ])("runs the jobs due at %i", async (scheduledTime, jobs) => {
    ran.jobs = [];

    await worker.scheduled({ scheduledTime }, env, { waitUntil: () => {} });

    expect(ran.jobs).toEqual(jobs);
  });
});
