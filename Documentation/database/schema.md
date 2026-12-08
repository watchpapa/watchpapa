# Database schema (`public`)

> Generated from the live database (`pg_class`, `pg_policies`, `pg_proc`) on 2026-10-13 and cross-checked against `Backend/src/db/migrations/` (001–048). It replaces the earlier `supabase_public_model.md`, `database_info.md`, `available_public_indexes.md` and the Express-era query audit, which described the TMDB content mirror that no longer exists.
>
> Narrative context, conventions and the per-migration history are in [../../CONTEXT.md](../../CONTEXT.md) ("Database Schema Summary", "Migration History"). To refresh this file, re-run the queries listed at the bottom.

## Principles

- **Only user data is stored.** Movies, shows, seasons, episodes, people, credits and genres are read live from TMDB by the Worker. User rows reference content by `(media_type, tmdb_id)`; there is no foreign key to any content table.
- **RLS is enabled on every `public` table.** The browser (supabase-js) is restricted by policies; the Worker connects through Hyperdrive as the pooler role, which bypasses RLS, so Worker queries scope by the authenticated user id themselves.
- **Writes that must not be client-controlled** (subscriptions, referrals, tier rewards, audit events, rating history, import jobs) have no client write policy; they go through the Worker or `SECURITY DEFINER` functions/triggers.
- `profile.id` is a UUID equal to `auth.users.id`; every other user table uses a `bigint` identity primary key.
- Time columns are `timestamptz`, defaulting to `now() AT TIME ZONE 'utc'`.

## User and social tables

| Table | Purpose | Key columns |
|---|---|---|
| `profile` | One row per account | `id` (= auth user), `username` (nullable until onboarding), `date_of_birth`, `is_adult`, `role` (0 user / 3 editor / 4 admin), `referral_code`, `bio`, `is_private`, `deleted_at`; settings: `setting_display_adult_content`, `setting_show_adult_tab`, `setting_blur_nsfw_posters`, `setting_language`, `setting_title_mode`, `setting_region`, `setting_watch_regions[]`, `setting_watch_providers[]`, `setting_home_row_order[]`, `setting_home_hidden_rows[]`, `setting_bottom_tab_middle`, `setting_allow_profile_share`, `email_marketing_opt_in`; avatar: `avatar_type`, `avatar_poster_*`, `avatar_upload_path`; banner: `banner_favourite_position`, `banner_crop`; `username_changed_at` |
| `user_rating` | A rating (1–10) of a movie, show, season or episode | `profile_id`, `media_type`, `tmdb_id`, `value`; `tmdb_show_id` + `season_number` (+ `episode_number`) for season/episode ratings |
| `user_rating_history` | One row per initial rating and every later change; written only by a trigger | `profile_id`, `media_type`, `tmdb_id`, `value`, `changed_at` |
| `watch_log` | One row per (re)watch of a movie, show, season or episode | `profile_id`, `media_type`, `tmdb_id`, `watched_at` (date; empty while a show or season is still being watched, and for an undated watch), `started_at` (shows and seasons), `is_undated`; `tmdb_show_id` + `season_number` (+ `episode_number`) for seasons and episodes. The extra columns come with migration 051 |
| `watchlist` | A named list | `profile_id`, `name` |
| `watchlist_item` | A title on a list | `watchlist_id`, `media_type`, `tmdb_id`, `watched` (legacy, unused by new code) |
| `profile_favourite` | Up to five pinned favourites | `profile_id`, `position` (1–5), `media_type`, `tmdb_id` |
| `user_followed_movies` / `user_followed_shows` | Follows that feed the calendar | `profile_id`, `tmdb_id` |
| `user_observe` | Observe (follow) relationships between users; `status` is `pending` or `accepted` | `observer_id`, `observed_id`, `accepted_at` |
| `user_block` | Blocks | `blocker_id`, `blocked_id` |
| `notification` | In-app notifications | `recipient_id`, `actor_id` (null for system notifications), `type`, `read_at`; from migration 052: `media_type`, `tmdb_id`, `detail` (jsonb), `deliver_at` |
| `user_banner_dismissals` | Banners a user has dismissed | `profile_id`, `banner_key`, `dismissed_at` |

## Migration 052 (`title_notifications`)

| Object | What it is |
|---|---|
| `notification` | Types `episodes`, `movie_release`, `streaming`; new columns above. Select, update and delete only once `deliver_at` has passed |
| `get_notifications(p_limit, p_offset, p_types)` | Replaces the two-argument version; `authenticated` only |
| `get_unread_notification_count()`, `mark_notifications_read(p_ids)` | Count and mark only what is due |
| `profile.setting_notify_episodes` / `_movies` / `_streaming` | Switches, default on |
| `notification_mute` | Muted titles. Own rows: select, insert, delete |
| `notification_sent` | What each profile was told (`key`), kept 60 days. No client access |
| `title_check` | Day each tracked title was last checked, and the countries recorded. No client access |
| `title_offer` | Provider ids that offered a title per country, forgotten after 30 days unseen. No client access |
| `audit_notification_mute()`, `audit_notification_settings()` | Audit triggers; no `EXECUTE` for users |

## Migration 055 (`delete_account_needs_sign_in`, applied 2026-12-08)

| Object | What it is |
|---|---|
| `signed_in_recently() → boolean` | The caller's `auth.sessions` row is less than 10 minutes old. `SECURITY DEFINER`; `authenticated` only |
| `delete_account()` | Raises `SIGN_IN_AGAIN` (`42501`) unless the above is true; `EXECUTE` revoked from `PUBLIC` and `anon` |

## Migration 054 (`stopped_show`, applied 2026-12-08)

| Object | What it is |
|---|---|
| `stopped_show` | Shows a user stopped watching (`profile_id`, `tmdb_id`, `stopped_at`). Own rows: select, insert, delete |
| `resume_stopped_show()` + trigger `trg_resume_stopped_show` | `AFTER INSERT` on `watch_log` for shows, seasons and episodes: removes the row |
| `audit_stopped_show()` + trigger `trg_audit_stopped_show` | Writes `show_stopped` and `show_resumed`; no `EXECUTE` for users |

## Migration 053 (`own_account_functions`, applied 2026-12-08)

| Object | What it is |
|---|---|
| `get_limit_status`, `record_login_day` | Serve the caller's own account, else `FORBIDDEN`; no `EXECUTE` for `anon` |
| `can_view_ratings` | False unless `p_viewer` is the caller |
| Table grants | `anon` and `authenticated` have no `TRUNCATE`, `REFERENCES`, `TRIGGER` or `MAINTAIN` on any table, new ones included |

## Migration 050 (`purge_deleted_accounts`, applied 2026-12-08)

| Object | What it is |
|---|---|
| `purge_deleted_accounts() → integer` | Erases accounts closed more than 29 days ago and their log entries. `SECURITY DEFINER`; `EXECUTE` revoked from `PUBLIC`, `anon`, `authenticated`, `service_role` |
| Job `purge-deleted-accounts` | Daily 02:30 UTC, calls the function |
| `referrals.referred_id` | Nullable, `ON DELETE SET NULL` |
| `announcements.author_id`, `archived_by` | `author_id` nullable; both `ON DELETE SET NULL` |
| Storage policy `avatars_select_own` | A user can read (and so delete) their own `${uid}/` folder |

## Migration 049 (`profile_timezone`, applied 2026-12-04)

| Object | What it is |
|---|---|
| `profile.timezone` | `text NOT NULL DEFAULT 'Europe/Berlin'` — where the user is; existing rows get the default. The client can write this column, so a trigger checks it; a change is not written to the audit log (checked 2026-12-08) |
| `profile_check_timezone()` + trigger `trg_profile_check_timezone` | `BEFORE INSERT OR UPDATE OF timezone`: rejects a name that is not in `pg_timezone_names` (`INVALID_TIMEZONE`) |
| `local_date(p_instant timestamptz, p_timezone text) → date` | The calendar date of an instant in a timezone (23:30 UTC on 5 November is 6 November in Auckland) |
| `watch_log.watched_at` | The column default `(now() AT TIME ZONE 'utc')::date` is **dropped**; the trigger below fills the date |
| `watch_log_set_local_date()` + trigger `trg_watch_log_set_local_date` | `BEFORE INSERT`, `SECURITY DEFINER` with a fixed `search_path`: a row without a date gets today in the profile's timezone; a date later than today there is rejected (`WATCHED_AT_IN_FUTURE`). The audit trigger of migration 044 is `AFTER INSERT`, so its row records the final date |

Migration 051 (`watch_log_ranges`, applied 2026-12-08) changes these:

| Object | What it is |
|---|---|
| `watch_log` checks | `watch_log_media_type_check` (movie, show, season, episode), `watch_log_place_check` (a season or episode names its show and numbers), `watch_log_range_check` (only shows and seasons have a start; a start is never after the end; movies and episodes always have a day; an `is_undated` row has none) |
| `watch_log_one_unfinished_idx`, `watch_log_one_undated_idx`, `watch_log_show_idx` | At most one unfinished and one undated watch per user and title; the seasons and episodes of one show |
| `watch_log_set_local_date()` | Now `BEFORE INSERT OR UPDATE OF started_at, watched_at`: neither day may be in the future; a row with neither day gets today unless it is `is_undated` |
| `audit_watch_dates()` + trigger `trg_audit_watch_log_dates` | `SECURITY DEFINER`, `EXECUTE` revoked: writes `watch_updated` when the days of a watch change |

The streak shown on profiles (`GET /api/insights/streaks/:profileId`) has **no table**: it is computed on request from the distinct `watch_log.watched_at` dates, in the profile's timezone. Because it reads `watch_log`, it follows the same rules as the data it comes from: rows cascade away if the profile row is ever hard-deleted, and a soft-deleted profile (`deleted_at` set by `delete_account()`) is treated as not existing by the endpoint.

## Plans, rewards and referrals

| Table | Purpose | Key columns |
|---|---|---|
| `user_subscriptions` | One row per user with a non-free plan (no row = free). Always read through `get_effective_tier()` | `profile_id`, `tier`, `source`, `is_early_adopter`, `earned_pro_plus_on_payments`, `expires_at` |
| `reward_codes` | Promo codes created by admins | `code`, `tier`, `duration_days`, `max_uses`, `current_uses`, `expires_at`, `is_active` |
| `reward_code_claims` | One claim per user per code | `code_id`, `profile_id` |
| `referrals` | Referrer → referred, with verification progress | `referrer_id`, `referred_id`, `status`, `login_day_count`, `last_login_date`, `completed_at` |
| `tier_reward` | Per-recipient ledger of admin bulk rewards (drives the one-time popup) | `profile_id`, `batch_id`, `tier`, `duration_days`, `expires_at`, `message`, `granted_by`, `acknowledged_at` |
| `system_settings` | Key/value flags (e.g. `payments_enabled_at`) | `key`, `value` |

See [../subscription_system.md](../subscription_system.md) for the rules.

## Platform tables

| Table | Purpose | Key columns |
|---|---|---|
| `announcements` | `/updates` posts (HTML body); soft-deleted via `archived` | `title`, `body`, `image_url`, `author_id`, `archived`, `archived_by`, `archived_at` |
| `audit_events` | Audit trail written by the Worker and by DB triggers; 90-day retention | `action`, `user_id`, `target_user_id`, `email`, `ip`, `method`, `path`, `body`, `status`, `source` (`worker`\|`db`) |
| `import_job` | Queue for background CSV imports, advanced by the Worker's cron trigger | `profile_id`, `status`, `payload`, `resolved`, `unresolved`, `resolve_cursor`, `total`, `result`, `error` |

## Empty scaffolding (TMDB mirror)

`movie`, `show`, `season`, `episode`, `person`, `person_aka`, `genres`, `department`, `job`, `movie_credits`, `show_credits`, `episode_credits`, `movie_genre`, `show_genre`, `script_logs` — emptied by migration 031. Their schema, indexes and RLS remain; **nothing reads or writes them**. Any change to them is pointless; drop them in a future migration if the scaffolding is no longer wanted.

## Row-level security summary

| Tables | Policy shape |
|---|---|
| `profile` | Authenticated users can read all profiles (public profile pages); insert and update only their own row. A column-level REVOKE plus trigger blocks changing `role` / `referral_code`; further triggers gate avatar upload and streaming-provider selection by plan |
| `user_rating` | Own insert/update/delete; read through `can_view_ratings(auth.uid(), profile_id)` (honours private accounts and observe relationships) — also open to `anon` through that function |
| `user_rating_history`, `watch_log`, `watchlist`, `watchlist_item`, `user_followed_*`, `import_job`, `tier_reward`, `user_banner_dismissals`, `reward_code_claims`, `user_subscriptions`, `referrals` | Own rows only (`profile_id = auth.uid()`, or either party for `referrals`). `user_rating_history` also allows deleting own entries. `import_job`, `tier_reward`, `user_subscriptions`, `referrals`, `reward_code_claims`, `user_banner_dismissals` are read-only for clients |
| `profile_favourite` | Any authenticated user can read; write own rows |
| `user_observe`, `user_block` | Read own relationships; observers insert; either party may delete an observe row; blockers manage their blocks |
| `notification` | Recipient reads, updates (mark read) and deletes |
| `announcements`, `audit_events`, `reward_codes`, `system_settings` | RLS on with **no client policies** — reachable only through the Worker |
| TMDB-mirror tables | Public `SELECT` (empty tables); `script_logs` readable by admins |

## Functions (RPCs and triggers)

**Callable by the browser (`authenticated`, some also `anon`)** — all `SECURITY DEFINER`:

| Function | Purpose |
|---|---|
| `get_effective_tier(p_profile_id)` | The one source of truth for a user's plan (handles expiry, early adopters, god) |
| `get_limit_status(p_profile_id)` | The caller's follow/watchlist usage vs. plan limits (own account only, migration 053) |
| `get_community_rating_stats(p_media_type, p_entity_id)` | Rating histogram / average for a title |
| `get_observed_ratings_for_entity(...)` | Ratings by people the viewer observes |
| `get_activity_feed_v2(p_limit, p_offset)` | Activity feed of observed users |
| `get_observers`, `get_observing`, `get_observe_counts`, `search_profiles`, `respond_observe_request` | Social graph |
| `get_notifications`, `get_unread_notification_count`, `mark_notifications_read` | Notifications |
| `acknowledge_tier_rewards(p_ids)` | Dismiss the tier-reward popup |
| `dismiss_banner`, `record_login_day`, `complete_profile_username`, `delete_account` | Account/onboarding helpers; `delete_account` **soft-deletes** (see CONTEXT.md) and, from migration 055, only within 10 minutes of a sign-in |
| `signed_in_recently` | Migration 055: whether the caller's session began less than 10 minutes ago; `authenticated` only |
| `can_view_ratings(p_viewer, p_target)` | Used by the `user_rating` read policy; from 053 it answers only when `p_viewer` is the caller |

**Not callable by clients** (`EXECUTE` revoked): `apply_tier_upgrade`, `_tier_rank`, `check_and_complete_referral`, `check_referral_tasks`, `audit_write`, `audit_skip`, and every trigger function — follow/watchlist limit enforcement (`enforce_follow_limit`, `enforce_watchlist_limit`), username cooldown, referral code and rewards, early-adopter grant, rating history (`log_user_rating_change`), observe/block side effects and notifications, plan guards (`guard_avatar_tier`, `guard_watch_providers_tier`, `guard_profile_sensitive_columns`), tier-reward notification, and the audit triggers (`audit_row_change`, `audit_profile_change`, `audit_user_follow_change`, `audit_notifications_cleared`).

`handle_new_user()` (trigger on `auth.users`, migration 026) creates the profile row at sign-up.

## Other database objects

- **Extensions:** `pg_trgm`, `unaccent` (installed in `public`, included in backups), `pg_cron`.
- **Scheduled jobs (`pg_cron`):** `audit-events-90d-cleanup` (daily 02:00 UTC, deletes `audit_events` older than 90 days) and `purge-deleted-accounts` (daily 02:30 UTC, see migration 050).
- **Storage:** public `avatars` bucket (5 MB, jpeg/png/webp); insert/update restricted to the owner's `${uid}/` folder and Pro+ via `get_effective_tier`; read and delete restricted to the owner's folder.
- **Not in the migrations folder:** `profile` and `handle_new_user` were first created in the dashboard.

## Refreshing this document

```sql
-- tables, columns, RLS flag
select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' order by 1;
-- policies
select tablename, policyname, cmd, roles, qual, with_check from pg_policies where schemaname='public' order by 1,2;
-- functions and who may execute them
select p.proname, p.prosecdef, has_function_privilege('authenticated', p.oid,'EXECUTE') as auth, has_function_privilege('anon', p.oid,'EXECUTE') as anon
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f' order by 1;
-- indexes
select tablename, indexname, indexdef from pg_indexes where schemaname='public' order by 1,2;
-- scheduled jobs
select jobname, schedule, command from cron.job;
```
