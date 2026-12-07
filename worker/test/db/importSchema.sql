-- The tables the import job writes to, as they are on the live project (checked
-- read-only 2026-12-08). Their original migrations (016, 017) build on content
-- tables that no longer exist, so they cannot be loaded here. 048 can.
CREATE TABLE public.watchlist (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_id  uuid        NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  name        text        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.watchlist_item (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  watchlist_id  bigint      NOT NULL REFERENCES public.watchlist(id) ON DELETE CASCADE,
  media_type    text        NOT NULL,
  tmdb_id       bigint      NOT NULL,
  watched       boolean     NOT NULL DEFAULT false,
  added_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (watchlist_id, media_type, tmdb_id)
);

CREATE TABLE public.user_rating (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_id  uuid        NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  media_type  text        NOT NULL,
  tmdb_id     bigint      NOT NULL,
  value       smallint    NOT NULL CHECK (value >= 1 AND value <= 10),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (profile_id, media_type, tmdb_id)
);

CREATE TABLE public.audit_events (
  id              bigserial   PRIMARY KEY,
  created_at      timestamptz NOT NULL DEFAULT now(),
  action          text        NOT NULL,
  user_id         uuid,
  email           text,
  ip              text,
  method          text        NOT NULL,
  path            text        NOT NULL,
  body            jsonb,
  status          smallint,
  target_user_id  uuid,
  source          text        NOT NULL DEFAULT 'worker'
);

-- Stand-in for the plan limit trigger (016): a user may own one watchlist.
CREATE FUNCTION public.enforce_watchlist_limit() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.watchlist WHERE profile_id = NEW.profile_id) THEN
    RAISE EXCEPTION 'WATCHLIST_LIMIT_REACHED: Your free plan allows up to 1 watchlist(s).';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER enforce_watchlist_limit_trigger
  BEFORE INSERT ON public.watchlist
  FOR EACH ROW EXECUTE FUNCTION public.enforce_watchlist_limit();
