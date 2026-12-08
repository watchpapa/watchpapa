import { pgErrorMessage } from "../db.js";
import { writeAuditRowEnv } from "../audit.js";
import { config } from "../env.js";
import { resolveChunk } from "./resolve.js";
import { commitImport, WatchlistGone } from "./commit.js";
import { markDone, markFailed, saveProgress } from "./jobRepo.js";
import { addResults, EMPTY_RESULT, rowsToCommit, sortMatches } from "./rows.js";

// One step of an import job. Each returns the job as it is afterwards, so the
// caller can take the next step without reading it again.

// Postgres error classes that come back on every retry: bad data (22), a broken
// constraint (23) and a rule raised by a trigger (P0), e.g. a plan limit.
const PERMANENT_SQLSTATE = /^(22|23|P0)/;

function isPermanent(error) {
  return (
    error instanceof WatchlistGone ||
    // The driver cannot encode the value, e.g. the date 2020-13-45.
    error instanceof RangeError ||
    PERMANENT_SQLSTATE.test(error?.code ?? "")
  );
}

async function refuseJob(sql, job, error) {
  const message = pgErrorMessage(error).replace(
    "WATCHLIST_LIMIT_REACHED: ",
    "",
  );
  await markFailed(sql, job.id, message || "Import failed");
  return { ...job, status: "failed" };
}

function commitRows(sql, job, rows) {
  const { watchlistId, newWatchlistName, conflictMode } = job.payload;
  return commitImport(sql, {
    profileId: job.profile_id,
    ...rows,
    watchlistId,
    newWatchlistName,
    conflictMode,
  });
}

function recordCommit(env, job, result) {
  return writeAuditRowEnv(env, {
    action: "import_committed",
    userId: job.profile_id,
    email: null,
    ip: null,
    method: "CRON",
    path: "/api/import/jobs",
    status: 200,
    targetUserId: null,
    body: JSON.stringify({
      jobId: job.id,
      conflictMode: job.payload.conflictMode,
      ...result,
    }),
  });
}

// A chunk that created the watchlist hands its id back. It is kept, so that
// later chunks add to that list instead of creating another.
function rememberWatchlist(payload, watchlistId) {
  const hasNoNewList = (watchlistId ?? null) === null;
  if (hasNoNewList || (payload.watchlistId ?? null) !== null) {
    return payload;
  }
  return { ...payload, watchlistId, newWatchlistName: null };
}

// Saves this chunk's rows and returns the job's new totals and payload.
async function saveRows(sql, job, rows) {
  const result = job.result ?? EMPTY_RESULT;
  if (rows.ratings.length === 0 && rows.watchlistItems.length === 0) {
    return { result, payload: job.payload };
  }
  const saved = await commitRows(sql, job, rows);
  return {
    result: addResults(result, saved),
    payload: rememberWatchlist(job.payload, saved.watchlistId),
  };
}

// Resolves the next chunk of films and saves their rows at once, so the profile
// fills up while the import runs.
async function resolveNextChunk(env, sql, job) {
  const films = job.payload.uniqueFilms ?? [];
  const start = job.resolve_cursor;
  const chunk = films.slice(start, start + config(env).importChunkMax);
  const matches = await resolveChunk(env, chunk);
  const { resolved, unresolved } = sortMatches(chunk, matches);

  let saved;
  try {
    saved = await saveRows(sql, job, rowsToCommit(job.payload, resolved));
  } catch (error) {
    // A job that can never succeed must not stay first in the queue: only one
    // job runs per tick.
    if (!isPermanent(error)) {
      throw error;
    }
    return refuseJob(sql, job, error);
  }

  const cursor = start + chunk.length;
  const next = {
    ...job,
    ...saved,
    resolved: { ...job.resolved, ...resolved },
    unresolved: [...job.unresolved, ...unresolved],
    resolve_cursor: cursor,
    status: cursor >= films.length ? "done" : "resolving",
  };
  await saveProgress(sql, next);
  if (next.status === "done") {
    await recordCommit(env, next, next.result);
  }
  return next;
}

// For a job left in 'committing' from before chunks were saved one by one: one
// commit of everything resolved. New jobs never get this status.
async function commitAll(env, sql, job) {
  try {
    const rows = rowsToCommit(job.payload, job.resolved);
    const result = await commitRows(sql, job, rows);
    await markDone(sql, job.id, result);
    await recordCommit(env, job, result);
    return { ...job, status: "done" };
  } catch (error) {
    return refuseJob(sql, job, error);
  }
}

export async function advanceJob(env, sql, job) {
  if (job.status === "pending" || job.status === "resolving") {
    return resolveNextChunk(env, sql, job);
  }
  if (job.status === "committing") {
    return commitAll(env, sql, job);
  }
  return job;
}
