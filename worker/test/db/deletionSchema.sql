-- What delete_account() touches besides the profile, in the smallest form that behaves
-- like the live project (checked read-only 2026-12-08).
ALTER TABLE auth.users
  ADD COLUMN deleted_at   timestamptz,
  ADD COLUMN updated_at   timestamptz,
  ADD COLUMN banned_until timestamptz,
  ADD COLUMN email_change text;

CREATE TABLE auth.identities (user_id uuid NOT NULL);
-- One row per sign-in. A refreshed token keeps its row.
CREATE TABLE auth.sessions (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL,
  created_at timestamptz
);

-- Same idea as Supabase's auth.jwt(): the claims of the request.
CREATE FUNCTION auth.jwt() RETURNS jsonb
  LANGUAGE sql STABLE
  AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}') $$;

CREATE TABLE public.user_followed_movies (profile_id uuid NOT NULL, tmdb_id bigint NOT NULL);
CREATE TABLE public.user_followed_shows (profile_id uuid NOT NULL, tmdb_id bigint NOT NULL);
