// The SQL of the notification job. It runs for everyone's data by design: each
// row it writes belongs to the one profile it was read for.

const PRO_TIERS = ["pro", "pro_plus", "god"];
// A title that leaves a service and is back within this time is not news.
const OFFER_MEMORY_DAYS = 30;
const SENT_MEMORY_DAYS = 60;

const csv = (text) => (text ? text.split(",") : []);

async function dueTitles(sql, today, limit) {
  const rows = await sql`
    with tracked as (
      select 'movie' as media_type, tmdb_id from public.user_followed_movies
      union select 'show', tmdb_id from public.user_followed_shows
      union select media_type, tmdb_id from public.watchlist_item where not watched
      union select 'show', coalesce(tmdb_show_id, tmdb_id) from public.watch_log where media_type <> 'movie'
      union select 'show', coalesce(tmdb_show_id, tmdb_id) from public.user_rating where media_type <> 'movie'
    )
    select tracked.media_type as "mediaType", tracked.tmdb_id as "tmdbId"
    from tracked
    left join public.title_check as done using (media_type, tmdb_id)
    where done.checked_on is null or done.checked_on < ${today}::date
    order by done.checked_on nulls first, tracked.media_type, tracked.tmdb_id
    limit ${limit}`;
  return rows.map((row) => ({ ...row, tmdbId: Number(row.tmdbId) }));
}

// Everyone who follows the title, has it on a list or, for a show, has watched
// or rated part of it, as the start of the query below.
const trackers = (sql, { mediaType, tmdbId }) => sql`
  with follows as (
    select profile_id, created_at from public.user_followed_movies
      where ${mediaType} = 'movie' and tmdb_id = ${tmdbId}
    union all select profile_id, created_at from public.user_followed_shows
      where ${mediaType} = 'show' and tmdb_id = ${tmdbId}
  ),
  listed as (
    select list.profile_id, list.name, item.added_at
    from public.watchlist_item as item
    join public.watchlist as list on list.id = item.watchlist_id
    where item.media_type = ${mediaType} and item.tmdb_id = ${tmdbId} and not item.watched
  ),
  who as (
    select profile_id from follows
    union select profile_id from listed
    union select profile_id from public.watch_log
      where ${mediaType} = 'show' and media_type <> 'movie' and coalesce(tmdb_show_id, tmdb_id) = ${tmdbId}
    union select profile_id from public.user_rating
      where ${mediaType} = 'show' and media_type <> 'movie' and coalesce(tmdb_show_id, tmdb_id) = ${tmdbId}
  )`;

// Days are told in the person's own time zone.
const profilesOf = (sql, title) => sql`
  ${trackers(sql, title)}
  select
    profile.id,
    profile.timezone,
    profile.setting_region as region,
    array_to_string(profile.setting_watch_regions, ',') as "watchRegions",
    array_to_string(profile.setting_watch_providers, ',') as "providerIds",
    public.get_effective_tier(profile.id) as tier,
    profile.setting_notify_episodes as "wantsEpisodes",
    profile.setting_notify_movies as "wantsMovies",
    profile.setting_notify_streaming as "wantsStreaming",
    (select min(follows.created_at at time zone profile.timezone)::date::text
      from follows where follows.profile_id = profile.id) as "followedOn",
    first_list.name as "listName",
    (first_list.added_at at time zone profile.timezone)::date::text as "listedOn"
  from who
  join public.profile on profile.id = who.profile_id and profile.deleted_at is null
  left join lateral (
    select name, added_at from listed where listed.profile_id = profile.id order by added_at limit 1
  ) as first_list on true
  where not exists (
    select 1 from public.notification_mute as mute
    where mute.profile_id = profile.id and mute.media_type = ${title.mediaType} and mute.tmdb_id = ${title.tmdbId}
  )
  and not exists (
    select 1 from public.stopped_show as stopped
    where stopped.profile_id = profile.id and ${title.mediaType} = 'show' and stopped.tmdb_id = ${title.tmdbId}
  )`;

// The rows of the diary that are about this title, for these profiles.
const watchesOf = (sql, { mediaType, tmdbId }, profileIds) => sql`
  select profile_id, media_type, season_number, episode_number,
         started_at::text as started_at, watched_at::text as watched_at, is_undated, created_at
  from public.watch_log
  where profile_id in ${sql(profileIds)}
    and coalesce(tmdb_show_id, tmdb_id) = ${tmdbId}
    and (media_type = 'movie') = (${mediaType} = 'movie')`;

const ratingsOf = (sql, { mediaType, tmdbId }, profileIds) => sql`
  select profile_id, media_type, season_number, episode_number, created_at
  from public.user_rating
  where profile_id in ${sql(profileIds)}
    and coalesce(tmdb_show_id, tmdb_id) = ${tmdbId}
    and (media_type = 'movie') = (${mediaType} = 'movie')`;

function withoutOwner(entry) {
  const copy = { ...entry };
  delete copy.profile_id;
  return copy;
}

function toViewer(row, { watches, ratings }) {
  const regions = csv(row.watchRegions);
  const fallback = row.region ? [row.region] : [];
  const services = PRO_TIERS.includes(row.tier) ? csv(row.providerIds) : [];
  const own = (rows) =>
    rows.filter((entry) => entry.profile_id === row.id).map(withoutOwner);
  return {
    id: row.id,
    timeZone: row.timezone,
    region: row.region ?? regions[0] ?? null,
    watchRegions: regions.length > 0 ? regions : fallback,
    providerIds: services.map(Number),
    wants: {
      episodes: row.wantsEpisodes,
      movies: row.wantsMovies,
      streaming: row.wantsStreaming,
    },
    followedOn: row.followedOn,
    list: row.listedOn ? { name: row.listName, addedOn: row.listedOn } : null,
    watches: own(watches),
    ratings: own(ratings),
  };
}

async function viewers(sql, title) {
  const profiles = await profilesOf(sql, title);
  if (profiles.length === 0) {
    return [];
  }
  const ids = profiles.map((row) => row.id);
  const watches = await watchesOf(sql, title, ids);
  const ratings = await ratingsOf(sql, title, ids);
  return profiles.map((row) => toViewer(row, { watches, ratings }));
}

// The ledger row and the notification are written together or not at all.
async function send(sql, draft) {
  const rows = await sql`
    with fresh as (
      insert into public.notification_sent (profile_id, key)
      values (${draft.profileId}, ${draft.key})
      on conflict do nothing
      returning profile_id
    )
    insert into public.notification (recipient_id, type, media_type, tmdb_id, detail, deliver_at)
    select profile_id, ${draft.type}, ${draft.mediaType}, ${draft.tmdbId},
           ${JSON.stringify(draft.detail)}::text::jsonb, ${draft.deliverAt.toISOString()}::timestamptz
    from fresh
    returning id`;
  return rows.length > 0;
}

async function knownOffers(sql, { mediaType, tmdbId }) {
  const rows = await sql`
    select region, provider_id as "providerId", offer
    from public.title_offer
    where media_type = ${mediaType} and tmdb_id = ${tmdbId}
    order by region, provider_id, offer`;
  return [...rows];
}

async function saveOffers(sql, { mediaType, tmdbId }, { offers, today }) {
  await sql`
    insert into public.title_offer (media_type, tmdb_id, region, provider_id, offer, last_seen_on)
    select distinct ${mediaType}, ${tmdbId}::bigint, found.region, found."providerId", found.offer, ${today}::date
    from jsonb_to_recordset(${JSON.stringify(offers)}::text::jsonb)
      as found(region text, "providerId" integer, offer text)
    on conflict (media_type, tmdb_id, region, provider_id, offer)
    do update set last_seen_on = excluded.last_seen_on`;
  await sql`
    delete from public.title_offer
    where media_type = ${mediaType} and tmdb_id = ${tmdbId}
      and last_seen_on < ${today}::date - ${OFFER_MEMORY_DAYS}::int`;
}

async function checkedRegions(sql, { mediaType, tmdbId }) {
  const [row] = await sql`
    select regions from public.title_check
    where media_type = ${mediaType} and tmdb_id = ${tmdbId}`;
  return csv(row?.regions);
}

const markChecked = (sql, { mediaType, tmdbId }, { today, regions }) => sql`
  insert into public.title_check (media_type, tmdb_id, checked_on, regions)
  values (${mediaType}, ${tmdbId}, ${today}::date, ${regions.join(",")})
  on conflict (media_type, tmdb_id)
  do update set checked_on = excluded.checked_on, regions = excluded.regions`;

// A failed check waits for tomorrow, so it cannot hold up the queue.
const postpone = (sql, { mediaType, tmdbId }, today) => sql`
  insert into public.title_check (media_type, tmdb_id, checked_on)
  values (${mediaType}, ${tmdbId}, ${today}::date)
  on conflict (media_type, tmdb_id) do update set checked_on = excluded.checked_on`;

const forgetOldSends = (sql, today) => sql`
  delete from public.notification_sent where sent_on < ${today}::date - ${SENT_MEMORY_DAYS}::int`;

const QUERIES = {
  dueTitles,
  viewers,
  send,
  knownOffers,
  saveOffers,
  checkedRegions,
  markChecked,
  postpone,
  forgetOldSends,
};

// `sql` is a postgres.js client or a transaction.
export function createNotifyRepo(sql) {
  return Object.fromEntries(
    Object.entries(QUERIES).map(([name, query]) => [
      name,
      (...args) => query(sql, ...args),
    ]),
  );
}
