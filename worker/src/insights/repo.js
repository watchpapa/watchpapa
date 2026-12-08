// Reads for the insights module. It only fetches facts and decides nothing:
// who may see what is the service's rule. `sql` is a postgres.js client (or a transaction).

async function getTimeZone(sql, userId) {
  const [row] = await sql`
    select timezone from public.profile where id = ${userId}`;
  return row ? row.timezone : null;
}

// ::text because the driver turns a DATE into a Date object at the server's midnight,
// which can shift the day; the streak code works on plain YYYY-MM-DD strings.
async function distinctWatchDates(sql, userId) {
  const rows = await sql`
    select distinct watched_at::text as "watchedOn"
    from public.watch_log
    where profile_id = ${userId} and watched_at is not null`;
  return rows.map((row) => row.watchedOn);
}

// A soft-deleted profile (delete_account() keeps the row) counts as not existing.
async function getVisibilityFacts(sql, viewerId, profileId) {
  const [row] = await sql`
    select
      profile.is_private as "isPrivate",
      exists (
        select 1 from public.user_block
        where (blocker_id = ${viewerId} and blocked_id = ${profileId})
           or (blocker_id = ${profileId} and blocked_id = ${viewerId})
      ) as "isBlocked"
    from public.profile
    where profile.id = ${profileId}
      and profile.deleted_at is null`;
  if (!row) {
    return { exists: false, isPrivate: false, isBlocked: false };
  }
  return { exists: true, ...row };
}

export function createInsightsRepo(sql) {
  return {
    getTimeZone: (userId) => getTimeZone(sql, userId),
    distinctWatchDates: (userId) => distinctWatchDates(sql, userId),
    getVisibilityFacts: (viewerId, profileId) =>
      getVisibilityFacts(sql, viewerId, profileId),
  };
}
