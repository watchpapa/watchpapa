-- The tables migration 052 and the notification queries work on, trimmed from the
-- live schema (columns read from information_schema on 2026-12-08). watch_log comes
-- from the real migrations.
CREATE TABLE public.watchlist (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.watchlist_item (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  watchlist_id bigint NOT NULL REFERENCES public.watchlist(id) ON DELETE CASCADE,
  media_type   text NOT NULL,
  tmdb_id      bigint NOT NULL,
  watched      boolean NOT NULL DEFAULT false,
  added_at     timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.user_followed_movies (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  tmdb_id    bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.user_followed_shows (LIKE public.user_followed_movies INCLUDING ALL);
CREATE TABLE public.user_rating (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_id     uuid NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  value          smallint NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  media_type     text NOT NULL,
  tmdb_id        bigint NOT NULL,
  tmdb_show_id   bigint,
  season_number  integer,
  episode_number integer
);
CREATE TABLE public.user_subscriptions (
  profile_id uuid PRIMARY KEY,
  tier       text NOT NULL
);
-- The real one (005) also handles expiry; these tests only need the stored tier.
CREATE FUNCTION public.get_effective_tier(p_profile_id uuid) RETURNS text
  LANGUAGE sql STABLE
  AS $$ SELECT coalesce((SELECT tier FROM public.user_subscriptions WHERE profile_id = p_profile_id), 'free') $$;

-- notification as 020 made it, with the types 047 allows.
CREATE TABLE public.notification (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipient_id uuid NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  actor_id     uuid REFERENCES public.profile(id) ON DELETE CASCADE,
  type         text NOT NULL CONSTRAINT notification_type_check
               CHECK (type IN ('new_observer', 'observe_request', 'request_accepted', 'tier_reward')),
  read_at      timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notification ENABLE ROW LEVEL SECURITY;
CREATE POLICY "notification: recipient read" ON public.notification FOR SELECT TO authenticated
  USING (recipient_id = auth.uid());
CREATE POLICY "notification: recipient update" ON public.notification FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid()) WITH CHECK (recipient_id = auth.uid());
CREATE POLICY "notification: recipient delete" ON public.notification FOR DELETE TO authenticated
  USING (recipient_id = auth.uid());
CREATE FUNCTION public.get_notifications(p_limit int DEFAULT 30, p_offset int DEFAULT 0)
  RETURNS SETOF public.notification LANGUAGE sql STABLE
  AS $$ SELECT * FROM public.notification LIMIT p_limit OFFSET p_offset $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification TO authenticated;
