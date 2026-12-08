import { Hono } from "hono";
import { withSql } from "../../db.js";
import { auditLog } from "../../audit.js";
import * as repo from "../../announcements/repo.js";

export const announcementsAdmin = new Hono();

announcementsAdmin.get("/", (c) =>
  withSql(c, async (sql) => c.json({ announcements: await repo.listAll(sql) })),
);

const changeById = (change) => (c) =>
  withSql(c, async (sql) => {
    await change(sql, c.req.param("id"));
    return c.json({ ok: true });
  });

announcementsAdmin.patch(
  "/:id/restore",
  auditLog("announcement_restored"),
  changeById(repo.restore),
);

announcementsAdmin.delete(
  "/:id",
  auditLog("announcement_deleted"),
  changeById(repo.remove),
);
