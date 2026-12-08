import { Hono } from "hono";
import { withSql } from "../../db.js";
import { auditLog, setAudit } from "../../audit.js";
import { ROLE } from "../../auth.js";
import { readJsonBody } from "../../requestBody.js";
import * as repo from "../../admin/userRepo.js";
import { BAD_REQUEST, NOT_FOUND } from "../../httpStatus.js";
import {
  ASSIGNABLE_TIERS,
  DURATION_ERROR,
  PAID_TIERS,
  parseDurationDays,
} from "../../plans.js";

export const users = new Hono();

const MIN_SEARCH_LENGTH = 2;
const SETTABLE_ROLES = [0, ROLE.EDITOR, ROLE.ADMIN];

const reject = (c, error) => c.json({ error }, BAD_REQUEST);
const tierError = (tiers) => `tier must be one of: ${[...tiers].join(", ")}`;

users.get("/search", async (c) => {
  const term = (c.req.query("email") ?? "").trim();
  if (term.length < MIN_SEARCH_LENGTH) {
    return reject(c, `Provide at least ${MIN_SEARCH_LENGTH} characters`);
  }
  return withSql(c, async (sql) =>
    c.json({ users: await repo.searchUsers(sql, term) }),
  );
});

users.get("/staff", (c) =>
  withSql(c, async (sql) => c.json({ staff: await repo.listStaff(sql) })),
);

// Runs change(sql) on an existing user and answers ok. A change may answer
// something else by returning a response.
const changeUser = (c, change) =>
  withSql(c, async (sql) => {
    if (!(await repo.userExists(sql, c.req.param("id")))) {
      return c.json({ error: "User not found" }, NOT_FOUND);
    }
    return (await change(sql)) ?? c.json({ ok: true });
  });

// Every change is audited with the user it was made to.
const withTarget = (handle) => async (c) => {
  const id = c.req.param("id");
  setAudit(c, { targetUserId: id });
  const payload = (await readJsonBody(c)) ?? {};
  return handle(c, { id, ...payload, isSelf: id === c.get("user").id });
};

users.patch(
  "/:id/role",
  auditLog("admin_role_set", ["role"]),
  withTarget((c, { id, role, isSelf }) => {
    if (!SETTABLE_ROLES.includes(role)) {
      return reject(c, "role must be 0, 3, or 4");
    }
    if (isSelf) {
      return reject(c, "Cannot modify your own role");
    }
    return changeUser(c, (sql) => repo.setRole(sql, { id, role }));
  }),
);

users.post(
  "/:id/grant-tier",
  auditLog("admin_tier_granted", ["tier", "durationDays"]),
  withTarget((c, { id, tier, durationDays }) => {
    if (!PAID_TIERS.has(tier)) {
      return reject(c, tierError(PAID_TIERS));
    }
    const days = parseDurationDays(durationDays);
    if (Number.isNaN(days)) {
      return reject(c, DURATION_ERROR);
    }
    return changeUser(c, (sql) => repo.grantUpgrade(sql, { id, tier, days }));
  }),
);

users.patch(
  "/:id/tier",
  auditLog("admin_tier_set", ["tier", "durationDays"]),
  withTarget((c, { id, tier, durationDays, isSelf }) => {
    if (!ASSIGNABLE_TIERS.has(tier)) {
      return reject(c, tierError(ASSIGNABLE_TIERS));
    }
    if (isSelf) {
      return reject(c, "Cannot modify your own tier");
    }
    return changeUser(c, async (sql) => {
      if (tier === "free") {
        return repo.removeSubscription(sql, id);
      }
      const days = parseDurationDays(durationDays);
      if (Number.isNaN(days)) {
        return reject(c, DURATION_ERROR);
      }
      return repo.setSubscription(sql, { id, tier, days });
    });
  }),
);
