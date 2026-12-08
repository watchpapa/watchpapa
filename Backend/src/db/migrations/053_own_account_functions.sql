-- 053_own_account_functions.sql — three functions answered about, or acted for, whatever
-- account they were given. Each now serves the caller only. The client roles also lose
-- table rights that nothing uses and row-level security does not cover.

CREATE OR REPLACE FUNCTION public.can_view_ratings(p_viewer uuid, p_target uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p_target IS NULL THEN false
    -- Answering for somebody else would tell who blocked or observes whom.
    WHEN p_viewer IS DISTINCT FROM auth.uid() THEN false
    WHEN p_viewer IS NOT NULL AND p_viewer = p_target THEN true
    WHEN p_viewer IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.user_block b
      WHERE (b.blocker_id = p_target AND b.blocked_id = p_viewer)
         OR (b.blocker_id = p_viewer AND b.blocked_id = p_target)
    ) THEN false
    WHEN COALESCE((SELECT pr.is_private FROM public.profile pr WHERE pr.id = p_target), true) = false THEN true
    WHEN p_viewer IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.user_observe o
      WHERE o.observer_id = p_viewer AND o.observed_id = p_target AND o.status = 'accepted'
    ) THEN true
    ELSE false
  END;
$$;

CREATE OR REPLACE FUNCTION public.get_limit_status(p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tier text;
BEGIN
  IF p_profile_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  SELECT public.get_effective_tier(p_profile_id) INTO v_tier;
  RETURN jsonb_build_object(
    'tier',            v_tier,
    'show_follows',    (SELECT COUNT(*) FROM public.user_followed_shows  WHERE profile_id = p_profile_id),
    'movie_follows',   (SELECT COUNT(*) FROM public.user_followed_movies WHERE profile_id = p_profile_id),
    'watchlist_count', (SELECT COUNT(*) FROM public.watchlist            WHERE profile_id = p_profile_id),
    'show_limit',      CASE v_tier WHEN 'free' THEN 3 WHEN 'premium' THEN NULL WHEN 'pro' THEN 100 WHEN 'pro_plus' THEN 100 WHEN 'god' THEN NULL ELSE 3 END,
    'movie_limit',     CASE v_tier WHEN 'free' THEN 1 WHEN 'premium' THEN NULL WHEN 'pro' THEN 100 WHEN 'pro_plus' THEN 100 WHEN 'god' THEN NULL ELSE 1 END,
    'combined_limit',  CASE v_tier WHEN 'premium' THEN 10 ELSE NULL END,
    'watchlist_limit', CASE v_tier WHEN 'free' THEN 1 WHEN 'premium' THEN 3 WHEN 'pro' THEN 10 WHEN 'pro_plus' THEN 10 WHEN 'god' THEN NULL ELSE 1 END
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_limit_status(uuid) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.record_login_day(p_profile_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_profile_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  UPDATE public.referrals
     SET login_day_count = login_day_count + 1,
         last_login_date = CURRENT_DATE
   WHERE referred_id = p_profile_id
     AND status = 'pending'
     AND login_day_count < 2
     AND (last_login_date IS NULL OR last_login_date < CURRENT_DATE);
END;
$$;

-- Reading and writing rows stays as it was: row-level security decides that.
REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES FROM anon, authenticated;
