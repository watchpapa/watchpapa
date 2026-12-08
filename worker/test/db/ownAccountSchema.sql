-- What migration 053 changes, as the live database had it before (read 2026-12-08):
-- three functions and Supabase's default grants. Loaded after notifySchema.sql,
-- which has the follows, lists and tiers they count.
CREATE TABLE public.user_observe (
  observer_id uuid NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  observed_id uuid NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  status      text NOT NULL
);
CREATE TABLE public.referrals (
  referred_id     uuid NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  status          text NOT NULL DEFAULT 'pending',
  login_day_count integer NOT NULL DEFAULT 0,
  last_login_date date
);

CREATE FUNCTION public.can_view_ratings(p_viewer uuid, p_target uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
  AS $$ SELECT true $$;
CREATE FUNCTION public.get_limit_status(p_profile_id uuid) RETURNS jsonb
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp
  AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.record_login_day(p_profile_id uuid) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp
  AS $$ SELECT $$;
REVOKE ALL ON FUNCTION public.record_login_day(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_limit_status(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_login_day(uuid) TO authenticated;

GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
