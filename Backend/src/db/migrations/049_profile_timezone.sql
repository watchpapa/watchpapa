-- Each user's timezone, and the local date of a watch_log row.
--
-- 1. profile.timezone: where the user is. Existing profiles get 'Europe/Berlin' (all current
--    users are in Poland or Germany, same clock rules). The client can write this column
--    directly, so a trigger rejects names that are not real timezones.
-- 2. local_date(instant, timezone): the calendar date of an instant in a timezone.
-- 3. watch_log: a row without a date gets today's date in the user's timezone (it used to get
--    the UTC date, which is the wrong day for anybody whose clock is ahead of or behind UTC
--    around midnight); a date later than today in the user's timezone is rejected on insert
--    (the trigger is BEFORE INSERT only, so an UPDATE can still set a later date).
--    The column default is dropped: a BEFORE INSERT trigger cannot tell an omitted date from
--    an explicit one while the default fills it in first.

ALTER TABLE public.profile
  ADD COLUMN timezone text NOT NULL DEFAULT 'Europe/Berlin';

CREATE FUNCTION public.profile_check_timezone() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = NEW.timezone) THEN
    RAISE EXCEPTION 'INVALID_TIMEZONE';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profile_check_timezone
  BEFORE INSERT OR UPDATE OF timezone ON public.profile
  FOR EACH ROW EXECUTE FUNCTION public.profile_check_timezone();

CREATE FUNCTION public.local_date(p_instant timestamptz, p_timezone text) RETURNS date
  LANGUAGE sql STABLE
  AS $$ SELECT (p_instant AT TIME ZONE p_timezone)::date $$;

ALTER TABLE public.watch_log ALTER COLUMN watched_at DROP DEFAULT;

-- SECURITY DEFINER with a fixed search_path: the trigger must read the user's timezone
-- whatever the row-level security of the caller.
CREATE FUNCTION public.watch_log_set_local_date() RETURNS trigger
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
