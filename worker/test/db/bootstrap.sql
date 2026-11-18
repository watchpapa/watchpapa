-- What a fresh Supabase project provides and the migrations rely on, in the smallest form
-- the trigger tests need: roles, the auth schema with a users table and auth.uid().
-- Loaded first into the throwaway Postgres (see helpers/database.js).

CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

CREATE TABLE auth.users (
  id    uuid PRIMARY KEY,
  email text
);

-- Same idea as Supabase's auth.uid(): the user id of the request, or null.
CREATE FUNCTION auth.uid() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
