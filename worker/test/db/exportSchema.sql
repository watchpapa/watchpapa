-- The tables the data export reads, with the columns it reads, as the live project had
-- them (checked read-only 2026-12-08). profile and user_block come from the baseline.
CREATE TABLE public.user_rating (
  profile_id uuid, media_type text, tmdb_id bigint, tmdb_show_id bigint,
  season_number int, episode_number int, value smallint,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.user_rating_history (
  profile_id uuid, media_type text, tmdb_id bigint, value smallint,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.watch_log (
  profile_id uuid, media_type text, tmdb_id bigint, tmdb_show_id bigint,
  season_number int, episode_number int, started_at date, watched_at date,
  is_undated boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.watchlist (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_id uuid, name text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.watchlist_item (
  watchlist_id bigint, media_type text, tmdb_id bigint,
  watched boolean NOT NULL DEFAULT false,
  added_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.user_followed_movies (
  profile_id uuid, tmdb_id bigint, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.user_followed_shows (LIKE public.user_followed_movies INCLUDING ALL);
CREATE TABLE public.profile_favourite (
  profile_id uuid, position int, media_type text, tmdb_id bigint
);
CREATE TABLE public.stopped_show (
  profile_id uuid, tmdb_id bigint, stopped_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.notification_mute (
  profile_id uuid, media_type text, tmdb_id bigint,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.user_observe (
  observer_id uuid, observed_id uuid, status text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.user_subscriptions (
  profile_id uuid, tier text, source text, expires_at timestamptz
);
CREATE TABLE public.reward_codes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, code text, tier text
);
CREATE TABLE public.reward_code_claims (
  code_id bigint, profile_id uuid, claimed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.tier_reward (
  profile_id uuid, tier text, message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.referrals (
  referrer_id uuid, referred_id uuid, status text,
  created_at timestamptz NOT NULL DEFAULT now()
);
