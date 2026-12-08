export class WatchlistGone extends Error {
  constructor() {
    super("Watchlist not found or does not belong to you");
    this.name = "WatchlistGone";
  }
}

// Called once per resolved chunk (cron.js) so ratings/watchlist rows land
// as soon as their films resolve, rather than in one commit at the very end
// — the profile fills in gradually as the import progresses. Takes a raw
// `sql` client (postgres.js), not the Hono `c`, since it runs outside a
// request. Throws on failure — the caller maps errors (e.g.
// WATCHLIST_LIMIT_REACHED) to a stored job.error.
//
// Returns `watchlistId` so a chunk that creates a new watchlist can hand its
// id back to the caller, which persists it onto the job payload — later
// chunks reuse that id instead of creating a duplicate watchlist each time.
//
const MAX_WATCHLIST_NAME_LENGTH = 100;

async function assertOwnsWatchlist(sql, watchlistId, profileId) {
  const [owner] =
    await sql`SELECT id FROM public.watchlist WHERE id = ${watchlistId} AND profile_id = ${profileId}`;
  if (!owner) {
    throw new WatchlistGone();
  }
}

async function createWatchlist(tx, profileId, name) {
  const [row] = await tx`
    INSERT INTO public.watchlist (profile_id, name, created_at, updated_at)
    VALUES (${profileId}, ${name.slice(0, MAX_WATCHLIST_NAME_LENGTH)}, now(), now())
    RETURNING id
  `;
  return Number(row.id);
}

// Returns how many ratings were written.
async function insertRatings(tx, { profileId, ratings, conflictMode }) {
  if (ratings.length === 0) {
    return 0;
  }
  const values = ratings.map((r) => ({
    profile_id: profileId,
    media_type: "movie",
    tmdb_id: r.tmdbId,
    value: r.value,
    created_at: r.ratedAt
      ? `${r.ratedAt}T00:00:00.000Z`
      : new Date().toISOString(),
  }));
  const conflict =
    conflictMode === "overwrite"
      ? tx`DO UPDATE SET value = EXCLUDED.value, created_at = EXCLUDED.created_at, updated_at = now()`
      : tx`DO NOTHING`;
  const inserted = await tx`
    INSERT INTO public.user_rating ${tx(values, "profile_id", "media_type", "tmdb_id", "value", "created_at")}
    ON CONFLICT (profile_id, media_type, tmdb_id) ${conflict}
    RETURNING id
  `;
  return inserted.length;
}

// Returns how many items were written. A watched item never becomes unwatched.
async function insertWatchlistItems(tx, watchlistId, items) {
  if (items.length === 0 || watchlistId === null) {
    return 0;
  }
  const values = items.map((w) => ({
    watchlist_id: watchlistId,
    media_type: "movie",
    tmdb_id: w.tmdbId,
    watched: w.watched,
  }));
  const inserted = await tx`
    INSERT INTO public.watchlist_item ${tx(values, "watchlist_id", "media_type", "tmdb_id", "watched")}
    ON CONFLICT (watchlist_id, media_type, tmdb_id)
    DO UPDATE SET watched = CASE WHEN EXCLUDED.watched THEN true ELSE public.watchlist_item.watched END
    RETURNING id
  `;
  return inserted.length;
}

// The watchlist the items go to: the chosen one, or a new one if there are items
// and a name for it. null when there is neither.
async function targetWatchlist(tx, { profileId, watchlistId, ...input }) {
  const name = input.newWatchlistName?.trim();
  if (input.watchlistItems.length === 0 || watchlistId !== null || !name) {
    return watchlistId;
  }
  return createWatchlist(tx, profileId, name);
}

// One transaction, so that one `watchpapa.audit_skip` (SET LOCAL, scoped to this
// transaction) suppresses the per-row audit triggers for the whole batch; the
// caller records one `import_committed` summary row instead.
function writeBatch(sql, input) {
  return sql.begin(async (tx) => {
    await tx`SELECT set_config('watchpapa.audit_skip', '1', true)`;
    const watchlistId = await targetWatchlist(tx, input);
    return {
      watchlistId,
      ratingsImported: await insertRatings(tx, input),
      watchlistAdded: await insertWatchlistItems(
        tx,
        watchlistId,
        input.watchlistItems,
      ),
    };
  });
}

function summarize({ ratings, watchlistItems }, written) {
  return {
    ratingsImported: written.ratingsImported,
    ratingsSkipped: ratings.length - written.ratingsImported,
    watchlistAdded: written.watchlistAdded,
    watchlistSkipped: watchlistItems.length - written.watchlistAdded,
    watchlistId: written.watchlistId ?? null,
  };
}

function toId(value) {
  return (value ?? null) === null ? null : Number(value);
}

// { profileId, ratings: [{tmdbId, value, ratedAt?}], watchlistItems: [{tmdbId, watched}],
//   watchlistId?, newWatchlistName?, conflictMode: 'skip'|'overwrite' }
export async function commitImport(sql, request) {
  const input = {
    ...request,
    ratings: request.ratings ?? [],
    watchlistItems: request.watchlistItems ?? [],
    watchlistId: toId(request.watchlistId),
  };
  if (input.ratings.length === 0 && input.watchlistItems.length === 0) {
    return summarize(input, {
      ratingsImported: 0,
      watchlistAdded: 0,
      watchlistId: request.watchlistId,
    });
  }
  if (input.watchlistId !== null) {
    await assertOwnsWatchlist(sql, input.watchlistId, input.profileId);
  }
  return summarize(input, await writeBatch(sql, input));
}
