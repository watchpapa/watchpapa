// The scheduled run of the notification job: a few titles at a time, so one run
// stays within the Free plan's limits.

import { getSqlFromEnv } from "../db.js";
import { orNullWhenUnknown } from "../content/unknown.js";
import { tmdbFetch } from "../tmdb/client.js";
import { TTL } from "../tmdb/lists.js";
import { checkTitle } from "./check.js";
import { createNotifyRepo } from "./repo.js";

// A trigger of its own (wrangler.jsonc): each run has its own limits.
export const NOTIFY_CRON = "*/2 * * * *";
// At most two TMDB requests each; 720 runs cover 2880 titles a day.
const TITLES_PER_TICK = 4;

function tmdbFor(env) {
  const get = (path, params, ttl) =>
    orNullWhenUnknown(tmdbFetch(env, path, params, { ttl }));
  return {
    movie: (id) =>
      get(
        `/movie/${id}`,
        { append_to_response: "release_dates,watch/providers" },
        TTL.watch,
      ),
    show: (id) =>
      get(`/tv/${id}`, { append_to_response: "watch/providers" }, TTL.show),
    season: (id, number) => get(`/tv/${id}/season/${number}`, {}, TTL.season),
  };
}

export async function checkDueTitles({ repo, tmdb, now, limit }) {
  const today = now.toISOString().slice(0, "YYYY-MM-DD".length);
  await repo.forgetOldSends(today);
  for (const title of await repo.dueTitles(today, limit)) {
    try {
      await checkTitle({ title, repo, tmdb, now });
    } catch (error) {
      console.error(
        `[NOTIFY] ${title.mediaType} ${title.tmdbId} failed:`,
        error?.message,
      );
      await repo.postpone(title, today);
    }
  }
}

export async function runNotifyTick(env, scheduledTime) {
  const sql = getSqlFromEnv(env);
  try {
    await checkDueTitles({
      repo: createNotifyRepo(sql),
      tmdb: tmdbFor(env),
      now: new Date(scheduledTime),
      limit: TITLES_PER_TICK,
    });
  } finally {
    await sql.end({ timeout: 5 });
  }
}
