import { describe, it, expect, vi } from "vitest";
import { Hono } from "hono";
import { globalRateLimit, mutationRateLimit } from "../src/ratelimit.js";

function makeBinding(answer = async () => ({ success: true })) {
  return { limit: vi.fn(answer) };
}

function appWith(middleware, userId) {
  return new Hono().get(
    "/",
    async (c, next) => {
      if (userId) {
        c.set("user", { id: userId });
      }
      await next();
    },
    middleware,
    (c) => c.text("through"),
  );
}

const FROM_IP = { headers: { "cf-connecting-ip": "203.0.113.7" } };

// Contract for the rate limit middlewares:
// - globalRateLimit counts per client IP, mutationRateLimit per signed-in user
//   (per IP when nobody is signed in)
// - over the limit is 429 { error: "Too many requests" }
// - a missing or failing binding lets the request through
describe("rate limits", () => {
  const IP = "203.0.113.7";

  it.each([
    {
      scope: "global, per IP",
      middleware: globalRateLimit,
      name: "RL_GLOBAL",
      userId: "user-1",
      key: IP,
    },
    {
      scope: "mutation, per user",
      middleware: mutationRateLimit,
      name: "RL_MUTATION",
      userId: "user-1",
      key: "user-1",
    },
    {
      scope: "mutation, signed out",
      middleware: mutationRateLimit,
      name: "RL_MUTATION",
      userId: null,
      key: IP,
    },
  ])("counts $scope", async ({ middleware, name, userId, key }) => {
    const binding = makeBinding();

    const res = await appWith(middleware, userId).request("/", FROM_IP, {
      [name]: binding,
    });

    expect(res.status).toBe(200);
    expect(binding.limit).toHaveBeenCalledWith({ key });
  });

  it("uses a placeholder key when there is no client IP", async () => {
    const binding = makeBinding();

    await appWith(globalRateLimit).request("/", {}, { RL_GLOBAL: binding });

    expect(binding.limit).toHaveBeenCalledWith({ key: "0.0.0.0" });
  });

  it("answers 429 over the limit", async () => {
    const binding = makeBinding(async () => ({ success: false }));

    const res = await appWith(globalRateLimit).request("/", FROM_IP, {
      RL_GLOBAL: binding,
    });

    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "Too many requests" });
  });

  it.each([
    ["is missing", {}],
    [
      "fails",
      {
        RL_GLOBAL: makeBinding(async () => {
          throw new Error("limiter down");
        }),
      },
    ],
  ])("lets the request through when the binding %s", async (_, env) => {
    const res = await appWith(globalRateLimit).request("/", FROM_IP, env);

    expect(res.status).toBe(200);
  });
});
