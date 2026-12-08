// Everything the signed-in user added or set, as rows of one shape: `record` says what
// a row is, and a row has only the columns that apply to it. Every query is scoped to
// that user, because the Worker's database role bypasses row level security.
//
// Left out on purpose: what the service wrote about them (security logs, notifications,
// import jobs). Those are answered on request.

// to_jsonb takes every column, so a new setting is exported without a change here.
const accountRows = (sql, id) => sql`
  select 'account' as record, setting.key as title, setting.value #>> '{}' as detail
  from public.profile, jsonb_each(to_jsonb(profile) - 'id' - 'deleted_at') as setting
  where profile.id = ${id} and setting.value <> 'null'::jsonb
  order by setting.key`;

const planRows = (sql, id) => sql`
  select 'plan' as record, tier as title, source as detail, expires_at::date::text as day
  from public.user_subscriptions where profile_id = ${id}`;

const ratingRows = (sql, id) => sql`
  select 'rating' as record, media_type, tmdb_id, tmdb_show_id, season_number, episode_number,
         value as rating, created_at::date::text as day
  from public.user_rating where profile_id = ${id}
  order by created_at desc`;

const ratingHistoryRows = (sql, id) => sql`
  select 'rating_history' as record, media_type, tmdb_id, value as rating,
         changed_at::date::text as day
  from public.user_rating_history where profile_id = ${id}
  order by changed_at desc`;

const watchRows = (sql, id) => sql`
  select 'watch' as record, media_type, tmdb_id, tmdb_show_id, season_number, episode_number,
         watched_at::text as day, started_at::text as started_on,
         case when is_undated then 'date unknown'
              when watched_at is null then 'still watching' end as detail
  from public.watch_log where profile_id = ${id}
  order by created_at desc`;

// A list without items still gives one row.
const watchlistRows = (sql, id) => sql`
  select 'watchlist' as record, list.name as list_name, item.media_type, item.tmdb_id,
         item.watched, coalesce(item.added_at, list.created_at)::date::text as day
  from public.watchlist list
  left join public.watchlist_item item on item.watchlist_id = list.id
  where list.profile_id = ${id}
  order by list.name, item.added_at desc`;

const followRows = (sql, id) => sql`
  select 'follow' as record, 'movie' as media_type, tmdb_id, created_at::date::text as day
  from public.user_followed_movies where profile_id = ${id}
  union all
  select 'follow', 'show', tmdb_id, created_at::date::text
  from public.user_followed_shows where profile_id = ${id}`;

const favouriteRows = (sql, id) => sql`
  select 'favourite' as record, media_type, tmdb_id, position::text as detail
  from public.profile_favourite where profile_id = ${id}
  order by position`;

const stoppedShowRows = (sql, id) => sql`
  select 'stopped_show' as record, 'show' as media_type, tmdb_id, stopped_at::date::text as day
  from public.stopped_show where profile_id = ${id}`;

const mutedRows = (sql, id) => sql`
  select 'muted' as record, media_type, tmdb_id, created_at::date::text as day
  from public.notification_mute where profile_id = ${id}`;

// Who blocked this user is not theirs to see, so only their own blocks are listed.
const peopleRows = (sql, id) => sql`
  select 'observing' as record, other.username as title, link.status as detail,
         link.created_at::date::text as day
  from public.user_observe link join public.profile other on other.id = link.observed_id
  where link.observer_id = ${id}
  union all
  select 'observer', other.username, link.status, link.created_at::date::text
  from public.user_observe link join public.profile other on other.id = link.observer_id
  where link.observed_id = ${id}
  union all
  select 'blocked', other.username, null, block.created_at::date::text
  from public.user_block block join public.profile other on other.id = block.blocked_id
  where block.blocker_id = ${id}`;

const rewardRows = (sql, id) => sql`
  select 'reward_code' as record, code.code as title, code.tier as detail,
         claim.claimed_at::date::text as day
  from public.reward_code_claims claim join public.reward_codes code on code.id = claim.code_id
  where claim.profile_id = ${id}
  union all
  select 'tier_reward', tier, message, created_at::date::text
  from public.tier_reward where profile_id = ${id}`;

// The other side of an invite is somebody else's data, so it is not named.
const referralRows = (sql, id) => sql`
  select case when referrer_id = ${id} then 'referral_sent' else 'referral_received' end as record,
         status as detail, created_at::date::text as day
  from public.referrals where referrer_id = ${id} or referred_id = ${id}`;

const SECTIONS = [
  accountRows,
  planRows,
  ratingRows,
  ratingHistoryRows,
  watchRows,
  watchlistRows,
  followRows,
  favouriteRows,
  stoppedShowRows,
  mutedRows,
  peopleRows,
  rewardRows,
  referralRows,
];

// The address lives with the sign-in, not in the profile, so it comes from the token.
export async function exportRows(sql, user) {
  const rows = user.email
    ? [{ record: "account", title: "email", detail: user.email }]
    : [];
  for (const section of SECTIONS) {
    rows.push(...(await section(sql, user.id)));
  }
  return rows;
}
