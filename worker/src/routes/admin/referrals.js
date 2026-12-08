import { Hono } from "hono";
import { withSql } from "../../db.js";
import { referralSummary, topReferrers } from "../../admin/statsRepo.js";

export const referrals = new Hono();

referrals.get("/leaderboard", (c) =>
  withSql(c, async (sql) => {
    const [summary, leaderboard] = await Promise.all([
      referralSummary(sql),
      topReferrers(sql),
    ]);
    return c.json({ summary, leaderboard });
  }),
);
