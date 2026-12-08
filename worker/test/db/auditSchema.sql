-- The audit log and its two helpers as migration 044 has them. 044 itself cannot be
-- loaded here: it attaches triggers to many tables the tests do not build.
CREATE TABLE public.audit_events (
  id             bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  action         text        NOT NULL,
  user_id        uuid,
  email          text,
  ip             text,
  method         text,
  path           text,
  body           jsonb,
  status         smallint,
  target_user_id uuid,
  source         text        NOT NULL DEFAULT 'worker',
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION public.audit_skip() RETURNS boolean
  LANGUAGE sql STABLE
  SET search_path = public, pg_temp
  AS $$ SELECT current_setting('watchpapa.audit_skip', true) = '1' $$;

CREATE FUNCTION public.audit_write(
  p_action text, p_user uuid, p_method text, p_table text, p_body jsonb, p_target uuid DEFAULT NULL
) RETURNS void
  LANGUAGE sql SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    INSERT INTO public.audit_events (action, user_id, email, ip, method, path, body, status, target_user_id, source)
    VALUES (p_action, p_user, NULL, NULL, p_method, 'direct/' || p_table, p_body, NULL, p_target, 'db')
  $$;
