import { Hono } from "hono";
import { withSql } from "../../db.js";
import { ACTION_GROUPS, AUDIT_ACTIONS, SOURCES } from "../../auditActions.js";
import { readPaging } from "../../paging.js";
import { BAD_REQUEST } from "../../httpStatus.js";
import * as repo from "../../admin/auditLogRepo.js";
import {
  AUTH_ACTIONS,
  parseAuthFilters,
  parseEventFilters,
} from "../../admin/auditLogFilters.js";

export const auditLog = new Hono();

// One page of a log with the total that matches the filters.
const logPage =
  ({ parse, list, count }) =>
  async (c) => {
    const { error, filters } = parse(c.req.query());
    if (error) {
      return c.json({ error }, BAD_REQUEST);
    }
    const { page, limit, offset } = readPaging(c);
    return withSql(c, async (sql) => {
      const [events, [{ total }]] = await Promise.all([
        list(sql, filters, { limit, offset }),
        count(sql, filters),
      ]);
      return c.json({ events, total, page, limit });
    });
  };

// The registry, for the UI's filter menu and colours.
auditLog.get("/actions", (c) =>
  c.json({
    groups: ACTION_GROUPS,
    actions: AUDIT_ACTIONS,
    sources: SOURCES,
    authActions: AUTH_ACTIONS,
  }),
);

auditLog.get(
  "/",
  logPage({
    parse: parseEventFilters,
    list: repo.listEvents,
    count: repo.countEvents,
  }),
);

// Supabase Auth's log: sign-in and out, password recovery, OAuth, token refresh,
// deletions.
auditLog.get(
  "/auth",
  logPage({
    parse: parseAuthFilters,
    list: repo.listAuthEvents,
    count: repo.countAuthEvents,
  }),
);
