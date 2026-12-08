-- 055_delete_account_needs_sign_in.sql — closing an account asks for a fresh sign-in.
--
-- An open session was enough to close an account for good, so a phone left unlocked
-- could do it. delete_account() now also asks that the caller's session began with a
-- sign-in in the last 10 minutes.
--
-- delete_account() was created in the dashboard; this is also its first copy in a
-- migration. Apart from the check, the body is the live one of 2026-12-08.

CREATE OR REPLACE FUNCTION public.signed_in_recently()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_temp
AS $$
  -- A refreshed token keeps its session, so the session's start is the sign-in itself.
  SELECT EXISTS (
    SELECT 1
    FROM auth.sessions
    WHERE id = (auth.jwt() ->> 'session_id')::uuid
      AND user_id = auth.uid()
      AND created_at > now() - interval '10 minutes'
  );
$$;
REVOKE EXECUTE ON FUNCTION public.signed_in_recently() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.signed_in_recently() TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_account()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
declare
  uid uuid := auth.uid();
  ts timestamptz := now();
  email_suffix text := '-deleted|id=' || uid::text;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  if not public.signed_in_recently() then
    raise exception 'SIGN_IN_AGAIN: sign in again to delete your account'
      using errcode = '42501';
  end if;

  delete from public.user_followed_movies where profile_id = uid;
  delete from public.user_followed_shows where profile_id = uid;

  update public.profile
  set deleted_at = coalesce(deleted_at, ts),
      updated_at = ts,
      username = case
        when deleted_at is null then 'deleted_' || left(replace(uid::text, '-', ''), 12)
        else username
      end,
      setting_display_adult_content = false
  where id = uid;

  delete from auth.identities where user_id = uid;

  update auth.users u
  set deleted_at = coalesce(deleted_at, ts),
      updated_at = ts,
      banned_until = coalesce(banned_until, '9999-12-31 23:59:59+00'::timestamptz),
      email = case
        when email is null then null
        when position(email_suffix in email) > 0 then email
        else email || email_suffix
      end,
      email_change = case
        when email_change is null then null
        when position(email_suffix in email_change) > 0 then email_change
        else email_change || email_suffix
      end
  where id = uid;
end;
$$;
REVOKE EXECUTE ON FUNCTION public.delete_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_account() TO authenticated;
