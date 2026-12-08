-- Watches of seasons and episodes, and shows and seasons watched over a range of days.
--
-- 1. watch_log can hold a season or an episode. Like user_rating it then names the show
--    and the numbers, so a title page can find them without asking TMDB for ids.
-- 2. started_at is the first day of a show or season watch. watched_at stays the day it
--    was finished; empty means still watching, and such a row counts as no watch.
--    is_undated is "watched, I don't remember when": a watch with no day at all. It needs
--    its own column, because a row without a day otherwise gets today.
-- 3. The date trigger of 049 now also runs when a day is changed, so finishing a watch
--    cannot put it in the future.
-- 4. Changing the days of a watch is written to the audit log (044 only records inserts
--    and deletes of watch_log).
--
-- The table keeps the row-level security of 038: owners only.

ALTER TABLE public.watch_log
  ADD COLUMN tmdb_show_id   bigint,
  ADD COLUMN season_number  integer,
  ADD COLUMN episode_number integer,
  ADD COLUMN started_at     date,
  ADD COLUMN is_undated     boolean NOT NULL DEFAULT false,
  ALTER COLUMN watched_at DROP NOT NULL,
  DROP CONSTRAINT watch_log_media_type_check,
  ADD CONSTRAINT watch_log_media_type_check
    CHECK (media_type IN ('movie', 'show', 'season', 'episode')),
  ADD CONSTRAINT watch_log_place_check CHECK (
    CASE media_type
      WHEN 'season'  THEN tmdb_show_id IS NOT NULL AND season_number IS NOT NULL
      WHEN 'episode' THEN tmdb_show_id IS NOT NULL AND season_number IS NOT NULL AND episode_number IS NOT NULL
      ELSE true
    END),
  ADD CONSTRAINT watch_log_range_check CHECK (
    CASE
      WHEN is_undated
        THEN started_at IS NULL AND watched_at IS NULL
      WHEN media_type IN ('show', 'season')
        THEN (started_at IS NOT NULL OR watched_at IS NOT NULL) AND (started_at <= watched_at) IS NOT FALSE
      ELSE started_at IS NULL AND watched_at IS NOT NULL
    END);

CREATE UNIQUE INDEX watch_log_one_unfinished_idx
  ON public.watch_log (profile_id, media_type, tmdb_id) WHERE watched_at IS NULL AND NOT is_undated;
CREATE UNIQUE INDEX watch_log_one_undated_idx
  ON public.watch_log (profile_id, media_type, tmdb_id) WHERE is_undated;
-- A show page reads the seasons and episodes watched of that show.
CREATE INDEX watch_log_show_idx
  ON public.watch_log (profile_id, tmdb_show_id) WHERE tmdb_show_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.watch_log_set_local_date() RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = public, pg_catalog
  AS $$
DECLARE
  v_today date;
BEGIN
  SELECT public.local_date(now(), p.timezone) INTO v_today
    FROM public.profile p WHERE p.id = NEW.profile_id;

  IF TG_OP = 'INSERT' AND NEW.watched_at IS NULL AND NEW.started_at IS NULL AND NOT NEW.is_undated THEN
    NEW.watched_at := v_today;
  END IF;
  IF NEW.watched_at > v_today OR NEW.started_at > v_today THEN
    RAISE EXCEPTION 'WATCHED_AT_IN_FUTURE';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.watch_log_set_local_date() FROM PUBLIC, anon, authenticated;

DROP TRIGGER trg_watch_log_set_local_date ON public.watch_log;
CREATE TRIGGER trg_watch_log_set_local_date
  BEFORE INSERT OR UPDATE OF started_at, watched_at ON public.watch_log
  FOR EACH ROW EXECUTE FUNCTION public.watch_log_set_local_date();

CREATE FUNCTION public.audit_watch_dates() RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
BEGIN
  IF public.audit_skip() THEN RETURN NEW; END IF;
  PERFORM public.audit_write(
    'watch_updated', COALESCE(auth.uid(), NEW.profile_id), 'PATCH', TG_TABLE_NAME,
    jsonb_build_object('media_type', NEW.media_type, 'tmdb_id', NEW.tmdb_id,
                       'started_at', NEW.started_at, 'watched_at', NEW.watched_at));
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.audit_watch_dates() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_audit_watch_log_dates
  AFTER UPDATE OF started_at, watched_at ON public.watch_log
  FOR EACH ROW
  WHEN ((OLD.started_at, OLD.watched_at) IS DISTINCT FROM (NEW.started_at, NEW.watched_at))
  EXECUTE FUNCTION public.audit_watch_dates();
