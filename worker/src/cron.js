import { getSqlFromEnv } from "./db.js";
import { advanceJob } from "./import/advance.js";
import { claimJob, claimOldestJobs } from "./import/jobRepo.js";

// Import-job background processor, driven entirely by the Cron Trigger
// (wrangler.jsonc `triggers.crons`, once a minute — the Free plan's minimum;
// no Durable Objects/alarms available).
//
// An earlier version tried to go faster by having each chunk fire the next
// one itself via a self-fetch (`ctx.waitUntil(fetch(own url))`), so a whole
// import would finish in seconds instead of minutes. In production that self-
// chain never actually continued past its first hop — confirmed via
// `wrangler tail`: only the once-a-minute cron sweep ever advanced a job, not
// the chain calling itself. This reverts to the simpler thing proven reliable
// here: the cron tick advances each active job by a couple of chunks in a row.
//
// The real hard ceiling is Cloudflare's 50-subrequests-per-invocation limit
// (not CPU time) — each IMPORT_CHUNK_MAX(10)-film chunk can cost up to ~20
// TMDB fetches (`resolveOne` in import/resolve.js: a Letterboxd URI scrape +
// a /movie lookup, or a /search fallback), so JOBS_PER_TICK * STEPS_PER_JOB
// * 20 must stay well under 50. A first attempt at 3 jobs * 4 steps (up to
// 240 subrequests) hit "Too many subrequests by single Worker invocation"
// partway through and — worse — that error was treated as a permanent job
// failure. It isn't: the resolved/cursor state from every already-completed
// step is durably saved before the next step runs, so a mid-tick error here
// just means "stop for this tick, the next one resumes from the same
// cursor" — never fail the job for it. Only a commit the database
// would refuse again marks a job 'failed' (see import/advance.js).
const ACTIVE_STATUSES = new Set(["pending", "resolving", "committing"]);
const JOBS_PER_TICK = 1;
const STEPS_PER_JOB_PER_TICK = 2;

// Advances one freshly-created job by a single step, in-process (no HTTP self-
// call) — called via waitUntil right after POST /api/import/jobs inserts the
// row, so the UI shows real progress immediately instead of waiting up to a
// minute for the first cron tick. The cron tick above carries the rest.
export async function kickstartJob(env, jobId) {
  const sql = getSqlFromEnv(env);
  try {
    const job = await claimJob(sql, jobId);
    if (job) {
      // A thrown error here (network blip, subrequest budget) is never the
      // job's fault — just this invocation's. Leave its DB status untouched
      // so the next cron tick resumes it.
      await advanceJob(env, sql, job).catch((e) =>
        console.error("[IMPORT] kickstart step failed:", e?.message),
      );
    }
  } catch (e) {
    console.error("[IMPORT] kickstart failed:", e?.message);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

// A thrown step is transient (subrequest/CPU budget, network blip): stop here and
// let the next tick resume from the same cursor.
async function advanceSeveralSteps(env, sql, claimed) {
  let job = claimed;
  for (
    let step = 0;
    step < STEPS_PER_JOB_PER_TICK && ACTIVE_STATUSES.has(job.status);
    step++
  ) {
    try {
      job = await advanceJob(env, sql, job);
    } catch (error) {
      console.error(
        `[IMPORT] job ${job.id} step failed, will retry next tick:`,
        error?.message,
      );
      return;
    }
  }
}

// One cron tick: claims up to JOBS_PER_TICK active jobs and advances each by
// up to STEPS_PER_JOB_PER_TICK chunks in a row (stopping early once a job
// finishes), so an import completes in a handful of ticks instead of one
// chunk per tick.
export async function runImportTick(env) {
  const sql = getSqlFromEnv(env);
  try {
    const jobs = await claimOldestJobs(sql, JOBS_PER_TICK);
    for (const job of jobs) {
      await advanceSeveralSteps(env, sql, job);
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}
