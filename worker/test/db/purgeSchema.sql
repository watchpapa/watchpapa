-- What the account purge (050) touches besides the tables of the other schema files, in the
-- smallest form that behaves like the live project (checked read-only 2026-12-08).

-- Live, a profile goes with its auth.users row; the baseline's key has no cascade.
ALTER TABLE public.profile
  DROP CONSTRAINT profile_id_fkey,
  ADD CONSTRAINT profile_id_fkey
    FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Supabase's own sign-in log.
CREATE TABLE auth.audit_log_entries (
  id      serial PRIMARY KEY,
  payload json
);

-- Supabase Storage: the table the policies are on, and the folder helper they use.
CREATE SCHEMA storage;
CREATE TABLE storage.objects (
  id        serial PRIMARY KEY,
  bucket_id text NOT NULL,
  name      text NOT NULL
);
CREATE FUNCTION storage.foldername(name text) RETURNS text[]
  LANGUAGE sql IMMUTABLE
  AS $$ SELECT trim_array(string_to_array(name, '/'), 1) $$;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage TO authenticated;
GRANT SELECT, DELETE ON storage.objects TO authenticated;
-- As migration 033 has it.
CREATE POLICY "avatars_delete_own"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- pg_cron is not in the postgres image: keep what is scheduled, so a test can run it.
CREATE SCHEMA cron;
CREATE TABLE cron.job (jobname text PRIMARY KEY, schedule text, command text);
CREATE FUNCTION cron.schedule(jobname text, schedule text, command text) RETURNS void
  LANGUAGE sql
  AS $$ INSERT INTO cron.job VALUES (jobname, schedule, command) $$;
