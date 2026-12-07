import { describe, it, expect, vi, afterEach } from "vitest";
import { sendAlert, alreadyAlerted, cfGraphql } from "../src/alerts.js";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(response = new Response("{}")) {
  const fetch = vi.fn(async () => response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

// Contract for sendAlert(env, text):
// - posts the text to the webhook, in the field Discord reads and the one Slack
//   reads
// - never pings a user, role or channel on Discord
// - does nothing without a webhook
describe("sendAlert", () => {
  const env = { ALERT_WEBHOOK_URL: "https://hooks.test/abc" };

  it("posts the text for Discord and Slack", async () => {
    const fetch = stubFetch();

    await sendAlert(env, "hello");

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://hooks.test/abc");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toMatchObject({
      content: "hello",
      text: "hello",
    });
  });

  // Usernames end up in the text, and the database only limits their length.
  it("does not let the text ping anyone on Discord", async () => {
    const fetch = stubFetch();

    await sendAlert(env, "new user: @everyone");

    const [, init] = fetch.mock.calls[0];
    expect(JSON.parse(init.body).allowed_mentions).toEqual({ parse: [] });
  });

  it("does nothing without a webhook", async () => {
    const fetch = stubFetch();

    await sendAlert({}, "hello");

    expect(fetch).not.toHaveBeenCalled();
  });
});

// Contract for alreadyAlerted(key, ttlSeconds):
// - false the first time, and remembers the key for ttlSeconds (default 1 hour)
// - true while the key is remembered
describe("alreadyAlerted", () => {
  function stubCache() {
    const stored = new Map();
    vi.stubGlobal("caches", {
      default: {
        match: async (request) => stored.get(request.url),
        put: async (request, response) => stored.set(request.url, response),
      },
    });
    return stored;
  }

  it("is false once and then true", async () => {
    stubCache();

    expect(await alreadyAlerted("agent:a b")).toBe(false);
    expect(await alreadyAlerted("agent:a b")).toBe(true);
  });

  it.each([
    [undefined, "max-age=3600"],
    [60, "max-age=60"],
  ])("remembers for the ttl %s", async (ttlSeconds, header) => {
    const stored = stubCache();

    await alreadyAlerted("key", ttlSeconds);

    const [response] = stored.values();
    expect(response.headers.get("cache-control")).toBe(header);
  });
});

// Contract for cfGraphql(env, query): returns `data`; throws on an HTTP error or
// on the first GraphQL error.
describe("cfGraphql", () => {
  const env = { CF_ANALYTICS_TOKEN: "token" };

  it("sends the query with the token and returns the data", async () => {
    const fetch = stubFetch(Response.json({ data: { viewer: 1 } }));

    const data = await cfGraphql(env, "{viewer}");

    expect(data).toEqual({ viewer: 1 });
    const [, init] = fetch.mock.calls[0];
    expect(init.headers.authorization).toBe("Bearer token");
    expect(JSON.parse(init.body)).toEqual({ query: "{viewer}" });
  });

  it.each([
    [new Response("", { status: 403 }), "analytics HTTP 403"],
    [Response.json({ errors: [{ message: "bad" }] }), "analytics: bad"],
  ])("throws %#", async (response, message) => {
    stubFetch(response);

    await expect(cfGraphql(env, "{}")).rejects.toThrow(message);
  });
});
