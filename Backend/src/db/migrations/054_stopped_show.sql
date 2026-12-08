-- 054_stopped_show.sql — "I stopped watching this": a show leaves "Continue watching" and
-- the bell stays quiet about it, until an episode of it is logged again.

CREATE TABLE public.stopped_show (
  profile_id uuid        NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  tmdb_id    bigint      NOT NULL,
  stopped_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, tmdb_id)
);
ALTER TABLE public.stopped_show ENABLE ROW LEVEL SECURITY;
CREATE POLICY "stopped_show: own read" ON public.stopped_show FOR SELECT TO authenticated
  USING (profile_id = auth.uid());
CREATE POLICY "stopped_show: own insert" ON public.stopped_show FOR INSERT TO authenticated
  WITH CHECK (profile_id = auth.uid());
CREATE POLICY "stopped_show: own delete" ON public.stopped_show FOR DELETE TO authenticated
  USING (profile_id = auth.uid());
REVOKE ALL ON public.stopped_show FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.stopped_show TO authenticated;

-- Watching again is the way back, wherever the watch is logged from.
CREATE FUNCTION public.resume_stopped_show() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = public, pg_temp
  AS $$
BEGIN
  DELETE FROM public.stopped_show
   WHERE profile_id = NEW.profile_id AND tmdb_id = COALESCE(NEW.tmdb_show_id, NEW.tmdb_id);
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.resume_stopped_show() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_resume_stopped_show
  AFTER INSERT ON public.watch_log
  FOR EACH ROW WHEN (NEW.media_type <> 'movie')
  EXECUTE FUNCTION public.resume_stopped_show();

-- ─── Audit ────────────────────────────────────────────────────────────────────
CREATE FUNCTION public.audit_stopped_show() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
DECLARE
  r public.stopped_show := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
BEGIN
  IF public.audit_skip() THEN RETURN r; END IF;
  PERFORM public.audit_write(
    CASE WHEN TG_OP = 'DELETE' THEN 'show_resumed' ELSE 'show_stopped' END,
    COALESCE(auth.uid(), r.profile_id), CASE WHEN TG_OP = 'DELETE' THEN 'DELETE' ELSE 'POST' END,
    TG_TABLE_NAME, jsonb_build_object('tmdb_id', r.tmdb_id));
  RETURN r;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.audit_stopped_show() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_audit_stopped_show
  AFTER INSERT OR DELETE ON public.stopped_show
  FOR EACH ROW EXECUTE FUNCTION public.audit_stopped_show();
