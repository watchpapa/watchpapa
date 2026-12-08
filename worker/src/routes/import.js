import { Hono } from "hono";
import { requireAuth } from "../auth.js";
import { withSql } from "../db.js";
import { mutationRateLimit } from "../ratelimit.js";
import { auditLog, setAudit } from "../audit.js";
import { kickstartJob } from "../cron.js";
import { BAD_REQUEST, FORBIDDEN, NOT_FOUND } from "../httpStatus.js";
import { isPositiveInteger, parseJobRequest } from "../import/validateJob.js";
import {
  cancelJob,
  exportRows,
  findJob,
  insertJob,
  ownsWatchlist,
} from "../import/jobRepo.js";

// Background import: the client parses the CSV and dedupes to a film list,
// then hands it all to the Worker in one POST /jobs call. A Cloudflare Cron
// Trigger (cron.js, every minute) advances it several chunks at a time in the
// background, so the import finishes even if the tab that started it gets
// closed. Movies only (Letterboxd is movies-only; the watchpapa CSV
// round-trips movies).

export const importRoutes = new Hono();
importRoutes.use("*", requireAuth);
// GET /jobs/:id is polled every few seconds while a job is in flight (both
// from ImportPage and the global ImportStatusBadge) — keep it off the
// mutation limiter so status polling can't itself exhaust a user's mutation
// budget. Every other route stays mutation-limited as before.
importRoutes.use("/jobs", mutationRateLimit);
importRoutes.use("/jobs/:id", async (c, next) =>
  c.req.method === "GET" ? next() : mutationRateLimit(c, next),
);
importRoutes.use("/export", mutationRateLimit);

// Returns: { jobId }
async function createJob(c, job) {
  const profileId = c.get("user").id;
  return withSql(c, async (sql) => {
    const { watchlistId } = job;
    if (
      watchlistId !== null &&
      !(await ownsWatchlist(sql, watchlistId, profileId))
    ) {
      const error = "Watchlist not found or does not belong to you";
      return c.json({ error }, FORBIDDEN);
    }
    const jobId = await insertJob(sql, profileId, job);
    setAudit(c, { extra: { total: job.uniqueFilms.length } });
    c.executionCtx.waitUntil(kickstartJob(c.env, jobId));
    return c.json({ jobId });
  });
}

importRoutes.post("/jobs", auditLog("import_job_created"), async (c) => {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Bad JSON" }, BAD_REQUEST);
  }
  const { job, error } = parseJobRequest(body);
  return error ? c.json({ error }, BAD_REQUEST) : createJob(c, job);
});

// Runs work(sql, jobId, profileId) for a readable :id.
function withJobId(c, work) {
  const id = Number(c.req.param("id"));
  if (!isPositiveInteger(id)) {
    return c.json({ error: "Invalid job id" }, BAD_REQUEST);
  }
  return withSql(c, (sql) => work(sql, id, c.get("user").id));
}

function jobStatus(job) {
  return {
    status: job.status,
    done: job.resolve_cursor,
    total: job.total,
    unresolvedCount: Array.isArray(job.unresolved) ? job.unresolved.length : 0,
    unresolved: job.status === "done" ? job.unresolved : undefined,
    result: job.result,
    error: job.error,
  };
}

importRoutes.get("/jobs/:id", (c) =>
  withJobId(c, async (sql, id, profileId) => {
    const job = await findJob(sql, id, profileId);
    return job
      ? c.json(jobStatus(job))
      : c.json({ error: "Not found" }, NOT_FOUND);
  }),
);

importRoutes.delete("/jobs/:id", (c) =>
  withJobId(c, async (sql, id, profileId) =>
    (await cancelJob(sql, id, profileId))
      ? c.json({ ok: true })
      : c.json({ error: "Not found or already finished" }, NOT_FOUND),
  ),
);

// Returns JSON rows keyed by tmdb_id; the frontend hydrates Name/Year via
// /api/content/batch and composes the watchpapa CSV client-side.
importRoutes.get("/export", (c) =>
  withSql(c, async (sql) => c.json(await exportRows(sql, c.get("user").id))),
);
