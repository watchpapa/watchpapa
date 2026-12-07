import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  tmdbFetch,
  tmdbFetchAllSettled,
  TmdbError,
  TmdbNotFound,
} from "../src/tmdb/client.js";

const ENV = { TMDB_API_KEY_SECRET: "KEY123" };

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Answers with the given responses, one per call.
function stubTmdb(...responses) {
  const fetch = vi.fn(async () => responses.shift());
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const ok = () => Response.json({ id: 1 });
const failed = (status, headers = {}, body = "") =>
  new Response(body, { status, headers });

// Runs the call to its end, including any waits between retries.
async function settle(promise) {
  const outcome = promise.then(
    (value) => ({ value }),
    (error) => ({ error }),
  );
  await vi.runAllTimersAsync();
  return outcome;
}

// Contract for tmdbFetch(env, path, params, options):
// - answers the JSON body, cached at the edge for `ttl` seconds (default 1 hour)
// - no API key: TmdbError 503; a 404: TmdbNotFound
// - 429 and 5xx are retried `retries` times (default 2), waiting Retry-After
//   (at most 5 s) or 300 ms, then 600 ms
// - any other failure is a TmdbError with at most 200 characters of TMDB's body
describe("tmdbFetch", () => {
  it.each([
    [undefined, 3600],
    [{ ttl: 60 }, 60],
  ])("returns the body and caches it (%j)", async (options, cacheTtl) => {
    const fetch = stubTmdb(ok());

    const data = await tmdbFetch(ENV, "/movie/1", {}, options);

    expect(data).toEqual({ id: 1 });
    expect(fetch.mock.calls[0][1].cf).toEqual({
      cacheEverything: true,
      cacheTtl,
    });
  });

  it("fails with 503 without an API key", async () => {
    await expect(tmdbFetch({}, "/movie/1")).rejects.toMatchObject({
      status: 503,
    });
  });

  it("throws TmdbNotFound for a 404, without retrying", async () => {
    const fetch = stubTmdb(failed(404));

    const { error } = await settle(tmdbFetch(ENV, "/movie/1"));

    expect(error).toBeInstanceOf(TmdbNotFound);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    [429, { "retry-after": "2" }, 2000],
    [503, { "retry-after": "60" }, 5000],
    [500, {}, 300],
  ])("retries a %i after waiting", async (status, headers, waitMs) => {
    const fetch = stubTmdb(failed(status, headers), ok());

    const promise = tmdbFetch(ENV, "/movie/1");
    await vi.advanceTimersByTimeAsync(waitMs - 1);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    expect(await promise).toEqual({ id: 1 });
  });

  it("gives up after two retries, doubling the wait", async () => {
    const fetch = stubTmdb(failed(500), failed(500), failed(500));

    const { error } = await settle(tmdbFetch(ENV, "/movie/1"));

    expect(error).toBeInstanceOf(TmdbError);
    expect(error.status).toBe(500);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("does not retry other failures and shortens TMDB's body", async () => {
    const fetch = stubTmdb(failed(401, {}, "x".repeat(500)));

    const { error } = await settle(tmdbFetch(ENV, "/movie/1"));

    expect(error.message).toBe(`TMDB 401 for /movie/1: ${"x".repeat(200)}`);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

// The message reaches the client, so no part of the key may survive in it.
describe("tmdbFetch error messages", () => {
  it.each([
    ["twice", "KEY123 and KEY123"],
    ["across the 200 character cut", `${"x".repeat(196)}KEY123`],
  ])("never carry the API key, echoed %s", async (_, body) => {
    stubTmdb(failed(401, {}, body));

    const { error } = await settle(tmdbFetch(ENV, "/movie/1"));

    expect(error.message).not.toContain("KEY");
  });
});

// Contract: one result per request, in order; null where a request failed.
describe("tmdbFetchAllSettled", () => {
  it("keeps the order and turns a failure into null", async () => {
    stubTmdb(ok(), failed(404));

    const results = await tmdbFetchAllSettled(ENV, [
      { path: "/movie/1" },
      { path: "/movie/2" },
    ]);

    expect(results).toEqual([{ id: 1 }, null]);
  });
});
