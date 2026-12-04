-- 049_profile_timezone_down.sql — rollback of 049. Puts back the state before 049:
-- watch_log.watched_at defaults to today's UTC date again, and profile has no timezone column.
--
-- Roll the Worker back first (or before it is deployed): the streak endpoint selects
-- profile.timezone and fails without the column. Dropping the column also deletes the
-- timezones users have set since 049 was applied.
--
-- Order matters: the watch_log trigger uses local_date() and profile.timezone, so it goes first.

DROP TRIGGER IF EXISTS trg_watch_log_set_local_date ON public.watch_log;
DROP FUNCTION IF EXISTS public.watch_log_set_local_date();

-- The default as migration 038 created it.
ALTER TABLE public.watch_log
  ALTER COLUMN watched_at SET DEFAULT (now() AT TIME ZONE 'utc')::date;

DROP FUNCTION IF EXISTS public.local_date(timestamptz, text);

DROP TRIGGER IF EXISTS trg_profile_check_timezone ON public.profile;
DROP FUNCTION IF EXISTS public.profile_check_timezone();

ALTER TABLE public.profile DROP COLUMN IF EXISTS timezone;
