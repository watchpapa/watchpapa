import { Hono } from "hono";

// Sends a request to a Hono app the way the Worker runtime would, and waits for
// the work the app left running (waitUntil), such as the audit row.
export async function send(app, path, { method = "GET", body, env = {} } = {}) {
  const pending = [];
  const executionCtx = {
    waitUntil: (promise) => pending.push(promise),
    passThroughOnException: () => {},
  };
  const response = await app.request(
    path,
    {
      method,
      body: typeof body === "object" ? JSON.stringify(body) : body,
      headers: { "content-type": "application/json" },
    },
    { HYPERDRIVE: {}, ...env },
    executionCtx,
  );
  await Promise.all(pending);
  return response;
}

// A requireAuth / requireAdmin stand-in that signs the test user in.
export const SIGNED_IN_USER = Object.freeze({
  id: "user-1",
  email: "a@b.test",
});

export async function signIn(c, next) {
  c.set("user", SIGNED_IN_USER);
  await next();
}

// For routers whose sign-in check sits one level up (the admin routes).
export const signedIn = (routes) =>
  new Hono().use("*", signIn).route("/", routes);
