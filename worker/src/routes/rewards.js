import { Hono } from "hono";
import { requireAuth } from "../auth.js";
import { withSql } from "../db.js";
import { auditLog } from "../audit.js";
import { mutationRateLimit } from "../ratelimit.js";
import { readJsonBody } from "../requestBody.js";
import { claimRewardCode, REFUSAL } from "../rewards/claim.js";
import {
  BAD_REQUEST,
  CONFLICT,
  GONE,
  INTERNAL_SERVER_ERROR,
  NOT_FOUND,
} from "../httpStatus.js";

export const rewards = new Hono();

const REFUSAL_ANSWERS = {
  [REFUSAL.UNKNOWN]: [NOT_FOUND, "Reward code not found or no longer active"],
  [REFUSAL.USED_UP]: [GONE, "This reward code has no uses remaining"],
  [REFUSAL.ALREADY_CLAIMED]: [
    CONFLICT,
    "You have already claimed this reward code",
  ],
};

async function claim(c, code) {
  const profileId = c.get("user").id;
  try {
    const { refusal, tier, durationDays } = await withSql(c, (sql) =>
      claimRewardCode(sql, { code, profileId }),
    );
    if (refusal) {
      const [status, error] = REFUSAL_ANSWERS[refusal];
      return c.json({ error }, status);
    }
    return c.json({ ok: true, tier, durationDays });
  } catch (error) {
    console.error("reward claim failed:", error?.message);
    return c.json({ error: "Internal server error" }, INTERNAL_SERVER_ERROR);
  }
}

// POST /api/rewards/claim
rewards.post(
  "/claim",
  requireAuth,
  mutationRateLimit,
  auditLog("rewards", ["code"]),
  async (c) => {
    const payload = await readJsonBody(c);
    const code = (payload?.code ?? "").trim().toUpperCase();
    if (!code) {
      return c.json({ error: "code is required" }, BAD_REQUEST);
    }
    return claim(c, code);
  },
);
