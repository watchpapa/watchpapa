-- 050_purge_deleted_accounts.sql — erase closed accounts after 29 days.
--
-- delete_account() only marks an account closed (profile.deleted_at). The delete
-- dialog, help and privacy pages promise that the data goes within 30 days: a daily
-- job now does that, 29 days after closing.
--
-- THE FIRST RUN ERASES EVERY ACCOUNT ALREADY CLOSED FOR MORE THAN 29 DAYS, and an
-- erased account cannot be brought back (database backups aside).

-- ─── Records that outlive the account, without naming it ──────────────────────
-- A rewarded invite still counts towards the inviter's lifetime Pro (008).
ALTER TABLE public.referrals
  ALTER COLUMN referred_id DROP NOT NULL,
  DROP CONSTRAINT referrals_referred_id_fkey,
  ADD CONSTRAINT referrals_referred_id_fkey
    FOREIGN KEY (referred_id) REFERENCES public.profile(id) ON DELETE SET NULL;

-- An announcement is public content; without this, its author could not be erased.
ALTER TABLE public.announcements
  ALTER COLUMN author_id DROP NOT NULL,
  DROP CONSTRAINT announcements_author_id_fkey,
  ADD CONSTRAINT announcements_author_id_fkey
    FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE SET NULL,
  DROP CONSTRAINT announcements_archived_by_fkey,
  ADD CONSTRAINT announcements_archived_by_fkey
    FOREIGN KEY (archived_by) REFERENCES auth.users(id) ON DELETE SET NULL;

-- ─── The purge ────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.purge_deleted_accounts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  -- One day inside the promised 30, because the job runs once a day.
  grace_period CONSTANT interval := interval '29 days';
  expired uuid[];
BEGIN
  IF current_setting('role', true) IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'purge_deleted_accounts is not callable by users'
      USING ERRCODE = '42501';
  END IF;

  -- The deletes below must not be logged as things somebody did.
  PERFORM set_config('watchpapa.audit_skip', '1', true);

  expired := ARRAY(
    SELECT id FROM public.profile WHERE deleted_at < now() - grace_period
  );

  DELETE FROM public.referrals
  WHERE referred_id = ANY (expired) AND status <> 'rewarded';

  -- Takes the profile and everything keyed to it along (ON DELETE CASCADE).
  DELETE FROM auth.users WHERE id = ANY (expired);

  -- After the accounts: some delete triggers log even when told not to.
  DELETE FROM public.audit_events
  WHERE user_id = ANY (expired) OR target_user_id = ANY (expired);

  DELETE FROM auth.audit_log_entries
  WHERE payload ->> 'actor_id' = ANY (expired::text[])
     OR payload -> 'traits' ->> 'user_id' = ANY (expired::text[]);

  RETURN cardinality(expired);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.purge_deleted_accounts()
  FROM PUBLIC, anon, authenticated, service_role;

SELECT cron.schedule(
  'purge-deleted-accounts',
  '30 2 * * *',
  'SELECT public.purge_deleted_accounts()'
);

-- ─── Uploaded photos ──────────────────────────────────────────────────────────
-- Storage deletes only what the caller may also read. 033 gave delete without
-- read, so removing or replacing a photo left the old file in the public bucket.
DROP POLICY IF EXISTS "avatars_select_own" ON storage.objects;
CREATE POLICY "avatars_select_own"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
