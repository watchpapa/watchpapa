import { Hono } from "hono";
import { requireAuth, requireEditor } from "../auth.js";
import { withSql } from "../db.js";
import { mutationRateLimit } from "../ratelimit.js";
import { auditLog } from "../audit.js";
import { readJsonBody } from "../requestBody.js";
import { parseAnnouncement } from "../announcements/validate.js";
import * as repo from "../announcements/repo.js";
import { BAD_REQUEST, CREATED, NOT_FOUND } from "../httpStatus.js";

// Anyone may read; editors and admins may write.

export const announcements = new Hono();

const editorOnly = [requireAuth, mutationRateLimit, requireEditor];

announcements.get("/", (c) =>
  withSql(c, async (sql) =>
    c.json({ announcements: await repo.listPublished(sql) }),
  ),
);

const withAnnouncement = (handle) => async (c) => {
  const { error, announcement } = parseAnnouncement(await readJsonBody(c));
  return error ? c.json({ error }, BAD_REQUEST) : handle(c, announcement);
};

announcements.post(
  "/",
  ...editorOnly,
  auditLog("announcement_created", ["title"]),
  withAnnouncement((c, announcement) =>
    withSql(c, async (sql) => {
      const authorId = c.get("user").id;
      const row = await repo.insert(sql, { ...announcement, authorId });
      return c.json({ announcement: row }, CREATED);
    }),
  ),
);

announcements.patch(
  "/:id/archive",
  ...editorOnly,
  auditLog("announcement_archived"),
  (c) =>
    withSql(c, async (sql) => {
      const id = c.req.param("id");
      await repo.archive(sql, { id, archivedBy: c.get("user").id });
      return c.json({ ok: true });
    }),
);

announcements.patch(
  "/:id",
  ...editorOnly,
  auditLog("announcement_edited", ["title"]),
  withAnnouncement((c, announcement) =>
    withSql(c, async (sql) => {
      const id = c.req.param("id");
      const row = await repo.updatePublished(sql, { ...announcement, id });
      return row
        ? c.json({ announcement: row })
        : c.json({ error: "Announcement not found or archived" }, NOT_FOUND);
    }),
  ),
);
