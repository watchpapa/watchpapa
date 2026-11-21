import { Hono } from "hono";
import { requireAuth } from "../auth.js";
import { withSql } from "../db.js";
import { auditLog } from "../audit.js";
import { mutationRateLimit } from "../ratelimit.js";
import { createReferralRepo } from "../referral/repo.js";
import { OUTCOME, useReferralCode } from "../referral/service.js";

export const referral = new Hono();

// What the client is told for each way the rules can say no: [status, message].
const REFUSALS = {
  [OUTCOME.INVALID_FORMAT]: [400, "Invalid referral code format"],
  [OUTCOME.NOT_FOUND]: [404, "Referral code not found"],
  [OUTCOME.OWN_CODE]: [400, "You cannot use your own referral code"],
  [OUTCOME.ALREADY_USED]: [409, "You have already used a referral code"],
};

// POST /api/referral/use/:code  — port of Backend/src/routes/referral.js
referral.post("/use/:code", requireAuth, mutationRateLimit, auditLog("referral", ["code"]), async (c) => {
  const code = c.req.param("code") ?? "";
  const userId = c.get("user").id;

  return withSql(c, async (sql) => {
    const { outcome } = await useReferralCode({ repo: createReferralRepo(sql), userId, code });
    if (outcome === OUTCOME.OK) return c.json({ ok: true });

    const [status, error] = REFUSALS[outcome];
    return c.json({ error }, status);
  });
});
