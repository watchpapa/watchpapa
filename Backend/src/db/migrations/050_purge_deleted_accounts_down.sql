-- 050_purge_deleted_accounts_down.sql — rollback of 050. Stops the daily purge and puts
-- back the keys as they were. Accounts the job has already erased do not come back.
--
-- The two NOT NULLs return only if no row has lost its account since: otherwise this
-- stops there, and those rows have to be dealt with by hand first.

SELECT cron.unschedule('purge-deleted-accounts');
DROP FUNCTION IF EXISTS public.purge_deleted_accounts();

DROP POLICY IF EXISTS "avatars_select_own" ON storage.objects;

ALTER TABLE public.referrals
  ALTER COLUMN referred_id SET NOT NULL,
  DROP CONSTRAINT referrals_referred_id_fkey,
  ADD CONSTRAINT referrals_referred_id_fkey
    FOREIGN KEY (referred_id) REFERENCES public.profile(id) ON DELETE CASCADE;

ALTER TABLE public.announcements
  ALTER COLUMN author_id SET NOT NULL,
  DROP CONSTRAINT announcements_author_id_fkey,
  ADD CONSTRAINT announcements_author_id_fkey
    FOREIGN KEY (author_id) REFERENCES auth.users(id),
  DROP CONSTRAINT announcements_archived_by_fkey,
  ADD CONSTRAINT announcements_archived_by_fkey
    FOREIGN KEY (archived_by) REFERENCES auth.users(id);
