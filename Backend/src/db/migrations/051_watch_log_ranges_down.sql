-- Undo 051. This DELETES every season and episode watch and every unfinished or undated watch,
-- and the start days of the rest. Take a backup first.
-- Roll the frontend back before running it: the newer one reads these columns.

DROP TRIGGER IF EXISTS trg_audit_watch_log_dates ON public.watch_log;
DROP FUNCTION IF EXISTS public.audit_watch_dates();

DELETE FROM public.watch_log WHERE media_type IN ('season', 'episode') OR watched_at IS NULL;

DROP INDEX IF EXISTS public.watch_log_one_unfinished_idx;
DROP INDEX IF EXISTS public.watch_log_one_undated_idx;
DROP INDEX IF EXISTS public.watch_log_show_idx;

ALTER TABLE public.watch_log
  DROP CONSTRAINT watch_log_range_check,
  DROP CONSTRAINT watch_log_place_check,
  DROP CONSTRAINT watch_log_media_type_check,
  ADD CONSTRAINT watch_log_media_type_check CHECK (media_type IN ('movie', 'show')),
  ALTER COLUMN watched_at SET NOT NULL;

DROP TRIGGER trg_watch_log_set_local_date ON public.watch_log;

ALTER TABLE public.watch_log
  DROP COLUMN started_at,
  DROP COLUMN is_undated,
  DROP COLUMN tmdb_show_id,
  DROP COLUMN season_number,
  DROP COLUMN episode_number;

-- The function as 049 has it.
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

  IF NEW.watched_at IS NULL THEN
    NEW.watched_at := v_today;
  ELSIF NEW.watched_at > v_today THEN
    RAISE EXCEPTION 'WATCHED_AT_IN_FUTURE';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_watch_log_set_local_date
  BEFORE INSERT ON public.watch_log
  FOR EACH ROW EXECUTE FUNCTION public.watch_log_set_local_date();
