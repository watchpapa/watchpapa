import { Hono } from "hono";
import { requireAuth } from "../auth.js";
import { auditLog } from "../audit.js";
import { mutationRateLimit } from "../ratelimit.js";
import { OUTCOME } from "../referral/service.js";
import { useReferralCodeFromDatabase } from "../referral/useCode.js";

const BAD_REQUEST = 400;
const NOT_FOUND = 404;
const CONFLICT = 409;

// What the client is told for each way the rules can say no: [status, message].
const REFUSALS = {
  [OUTCOME.INVALID_FORMAT]: [BAD_REQUEST, "Invalid referral code format"],
  [OUTCOME.NOT_FOUND]: [NOT_FOUND, "Referral code not found"],
  [OUTCOME.OWN_CODE]: [BAD_REQUEST, "You cannot use your own referral code"],
  [OUTCOME.ALREADY_USED]: [CONFLICT, "You have already used a referral code"],
};

// Login, rate limit, audit and the rules are passed in, so the route can be tested without
// a database and without a real login. The route itself only turns an outcome into an answer.
export function createReferralRoutes({ auth, rateLimit, audit, useCode }) {
  const routes = new Hono();

  // POST /api/referral/use/:code  — port of Backend/src/routes/referral.js
  routes.post("/use/:code", auth, rateLimit, audit, async (c) => {
    const code = c.req.param("code") ?? "";
    const { outcome } = await useCode(c, { userId: c.get("user").id, code });
    if (outcome === OUTCOME.OK) {
      return c.json({ ok: true });
    }

    const [status, error] = REFUSALS[outcome];
    return c.json({ error }, status);
  });

  return routes;
}

// The wired route that index.js mounts. (Temporary: step 4e wires the factory in index.js.)
export const referral = createReferralRoutes({
  auth: requireAuth,
  rateLimit: mutationRateLimit,
  audit: auditLog("referral", ["code"]),
  useCode: useReferralCodeFromDatabase,
});
