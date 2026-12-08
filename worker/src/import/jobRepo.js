// The SQL of the import_job table.

// Claiming bumps updated_at under a row lock, so two ticks never take one job.
export function claimOldestJobs(sql, limit) {
  return sql`
    WITH claimed AS (
      SELECT id FROM public.import_job
      WHERE status IN ('pending', 'resolving', 'committing')
      ORDER BY created_at
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE public.import_job j
    SET updated_at = now()
    FROM claimed
    WHERE j.id = claimed.id
    RETURNING j.id, j.profile_id, j.payload, j.resolved, j.unresolved, j.resolve_cursor, j.total, j.status, j.result
  `;
}

export async function claimJob(sql, jobId) {
  const [job] = await sql`
    WITH claimed AS (
      SELECT id FROM public.import_job
      WHERE id = ${jobId} AND status IN ('pending', 'resolving', 'committing')
      FOR UPDATE SKIP LOCKED
    )
    UPDATE public.import_job j
    SET updated_at = now()
    FROM claimed
    WHERE j.id = claimed.id
    RETURNING j.id, j.profile_id, j.payload, j.resolved, j.unresolved, j.resolve_cursor, j.total, j.status, j.result
  `;
  return job ?? null;
}

// Stores the state of a job after a chunk.
export async function saveProgress(sql, job) {
  await sql`
    UPDATE public.import_job
    SET resolved = ${sql.json(job.resolved)}, unresolved = ${sql.json(job.unresolved)},
        resolve_cursor = ${job.resolve_cursor}, status = ${job.status}, result = ${sql.json(job.result)},
        payload = ${sql.json(job.payload)}, updated_at = now()
    WHERE id = ${job.id}
  `;
}

export async function markDone(sql, jobId, result) {
  await sql`
    UPDATE public.import_job
    SET status = 'done', result = ${sql.json(result)}, updated_at = now()
    WHERE id = ${jobId}
  `;
}

export async function markFailed(sql, jobId, message) {
  try {
    await sql`UPDATE public.import_job SET status = 'failed', error = ${message}, updated_at = now() WHERE id = ${jobId}`;
  } catch (error) {
    console.error("[IMPORT] failed to record job failure:", error?.message);
  }
}

// The queries of the routes. Every one is scoped to the signed-in user: the
// Worker's database role bypasses row level security.

export async function ownsWatchlist(sql, watchlistId, profileId) {
  const [owner] =
    await sql`SELECT id FROM public.watchlist WHERE id = ${watchlistId} AND profile_id = ${profileId}`;
  return Boolean(owner);
}

export async function insertJob(sql, profileId, payload) {
  const [row] = await sql`
    INSERT INTO public.import_job (profile_id, status, payload, total)
    VALUES (${profileId}, 'pending', ${sql.json(payload)}, ${payload.uniqueFilms.length})
    RETURNING id
  `;
  return row.id;
}

export async function findJob(sql, jobId, profileId) {
  const [job] = await sql`
    SELECT status, resolve_cursor, total, unresolved, result, error
    FROM public.import_job
    WHERE id = ${jobId} AND profile_id = ${profileId}
  `;
  return job ?? null;
}

// true when an unfinished job was cancelled.
export async function cancelJob(sql, jobId, profileId) {
  const rows = await sql`
    UPDATE public.import_job SET status = 'cancelled', updated_at = now()
    WHERE id = ${jobId} AND profile_id = ${profileId} AND status IN ('pending', 'resolving', 'committing')
    RETURNING id
  `;
  return rows.length > 0;
}

export async function exportRows(sql, profileId) {
  const ratings = await sql`
    SELECT tmdb_id, value, created_at
    FROM public.user_rating
    WHERE profile_id = ${profileId} AND media_type = 'movie'
    ORDER BY created_at DESC
  `;
  const watchlistItems = await sql`
    SELECT wi.tmdb_id, wi.watched, wi.added_at, w.name AS watchlist_name
    FROM public.watchlist_item wi
    JOIN public.watchlist w ON w.id = wi.watchlist_id
    WHERE w.profile_id = ${profileId} AND wi.media_type = 'movie'
    ORDER BY wi.added_at DESC
  `;
  return { ratings, watchlistItems };
}
