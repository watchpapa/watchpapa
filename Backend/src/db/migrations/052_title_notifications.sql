-- 052_title_notifications.sql — the bell tells you about new episodes, releases and
-- arrivals on your streaming services.
--
-- The Worker checks each tracked title once a day and writes the notifications then,
-- each to appear on a morning (deliver_at). Nothing about a title is stored but ids:
-- which services offered it (title_offer) is the only way to notice an arrival.

-- ─── notification ─────────────────────────────────────────────────────────────
ALTER TABLE public.notification
  DROP CONSTRAINT notification_type_check,
  ADD CONSTRAINT notification_type_check CHECK (type IN
    ('new_observer', 'observe_request', 'request_accepted', 'tier_reward',
     'episodes', 'movie_release', 'streaming')),
  ADD COLUMN media_type text CHECK (media_type IN ('movie', 'show')),
  ADD COLUMN tmdb_id    bigint,
  ADD COLUMN detail     jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN deliver_at timestamptz;

UPDATE public.notification SET deliver_at = created_at;

ALTER TABLE public.notification
  ALTER COLUMN deliver_at SET NOT NULL,
  ALTER COLUMN deliver_at SET DEFAULT now(),
  ADD CONSTRAINT notification_title_check CHECK (
    (type IN ('episodes', 'movie_release', 'streaming')) = (media_type IS NOT NULL AND tmdb_id IS NOT NULL));

-- One that is not due yet does not exist for its recipient, "clear all" included.
DROP POLICY "notification: recipient read" ON public.notification;
CREATE POLICY "notification: recipient read" ON public.notification FOR SELECT TO authenticated
  USING (recipient_id = auth.uid() AND deliver_at <= now());
DROP POLICY "notification: recipient update" ON public.notification;
CREATE POLICY "notification: recipient update" ON public.notification FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid() AND deliver_at <= now()) WITH CHECK (recipient_id = auth.uid());
DROP POLICY "notification: recipient delete" ON public.notification;
CREATE POLICY "notification: recipient delete" ON public.notification FOR DELETE TO authenticated
  USING (recipient_id = auth.uid() AND deliver_at <= now());

DROP FUNCTION public.get_notifications(int, int);
CREATE FUNCTION public.get_notifications(p_limit int DEFAULT 30, p_offset int DEFAULT 0, p_types text[] DEFAULT NULL)
RETURNS TABLE (
  id               bigint,
  type             text,
  actor_id         uuid,
  actor_username   text,
  actor_is_private boolean,
  read_at          timestamptz,
  created_at       timestamptz,
  media_type       text,
  tmdb_id          bigint,
  detail           jsonb,
  deliver_at       timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT n.id, n.type, n.actor_id, pr.username, pr.is_private, n.read_at, n.created_at,
         n.media_type, n.tmdb_id, n.detail, n.deliver_at
  FROM public.notification n
  LEFT JOIN public.profile pr ON pr.id = n.actor_id
  WHERE n.recipient_id = auth.uid()
    AND n.deliver_at <= now()
    AND (p_types IS NULL OR n.type = ANY (p_types))
  ORDER BY n.deliver_at DESC, n.id DESC
  LIMIT LEAST(COALESCE(p_limit, 30), 60)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
$$;
REVOKE ALL ON FUNCTION public.get_notifications(int, int, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_notifications(int, int, text[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_unread_notification_count()
RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COUNT(*)::int FROM public.notification
  WHERE recipient_id = auth.uid() AND read_at IS NULL AND deliver_at <= now();
$$;

CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids bigint[] DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.notification
     SET read_at = now()
   WHERE recipient_id = auth.uid()
     AND read_at IS NULL
     AND deliver_at <= now()
     AND (p_ids IS NULL OR id = ANY (p_ids));
END;
$$;

-- ─── What a user can switch off ───────────────────────────────────────────────
ALTER TABLE public.profile
  ADD COLUMN setting_notify_episodes  boolean NOT NULL DEFAULT true,
  ADD COLUMN setting_notify_movies    boolean NOT NULL DEFAULT true,
  ADD COLUMN setting_notify_streaming boolean NOT NULL DEFAULT true;

CREATE TABLE public.notification_mute (
  profile_id uuid        NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  media_type text        NOT NULL CHECK (media_type IN ('movie', 'show')),
  tmdb_id    bigint      NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, media_type, tmdb_id)
);
ALTER TABLE public.notification_mute ENABLE ROW LEVEL SECURITY;
CREATE POLICY "notification_mute: own read" ON public.notification_mute FOR SELECT TO authenticated
  USING (profile_id = auth.uid());
CREATE POLICY "notification_mute: own insert" ON public.notification_mute FOR INSERT TO authenticated
  WITH CHECK (profile_id = auth.uid());
CREATE POLICY "notification_mute: own delete" ON public.notification_mute FOR DELETE TO authenticated
  USING (profile_id = auth.uid());
REVOKE ALL ON public.notification_mute FROM anon;
GRANT SELECT, INSERT, DELETE ON public.notification_mute TO authenticated;

-- ─── The Worker's own records: no client policies at all ──────────────────────
-- What each person was already told, so clearing the bell does not bring it back.
CREATE TABLE public.notification_sent (
  profile_id uuid NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  key        text NOT NULL,
  sent_on    date NOT NULL DEFAULT current_date,
  PRIMARY KEY (profile_id, key)
);
-- When a title was last checked, and the countries whose offers were recorded.
CREATE TABLE public.title_check (
  media_type text   NOT NULL CHECK (media_type IN ('movie', 'show')),
  tmdb_id    bigint NOT NULL,
  checked_on date   NOT NULL,
  regions    text   NOT NULL DEFAULT '',
  PRIMARY KEY (media_type, tmdb_id)
);
CREATE TABLE public.title_offer (
  media_type   text    NOT NULL CHECK (media_type IN ('movie', 'show')),
  tmdb_id      bigint  NOT NULL,
  region       text    NOT NULL,
  provider_id  integer NOT NULL,
  offer        text    NOT NULL CHECK (offer IN ('flatrate', 'free', 'ads', 'rent', 'buy')),
  last_seen_on date    NOT NULL,
  PRIMARY KEY (media_type, tmdb_id, region, provider_id, offer)
);
ALTER TABLE public.notification_sent ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.title_check ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.title_offer ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_sent, public.title_check, public.title_offer FROM anon, authenticated;

-- ─── Audit ────────────────────────────────────────────────────────────────────
CREATE FUNCTION public.audit_notification_mute() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
DECLARE
  r public.notification_mute := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
BEGIN
  IF public.audit_skip() THEN RETURN r; END IF;
  PERFORM public.audit_write(
    CASE WHEN TG_OP = 'DELETE' THEN 'title_unmuted' ELSE 'title_muted' END,
    COALESCE(auth.uid(), r.profile_id), CASE WHEN TG_OP = 'DELETE' THEN 'DELETE' ELSE 'POST' END,
    TG_TABLE_NAME, jsonb_build_object('media_type', r.media_type, 'tmdb_id', r.tmdb_id));
  RETURN r;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.audit_notification_mute() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_audit_notification_mute
  AFTER INSERT OR DELETE ON public.notification_mute
  FOR EACH ROW EXECUTE FUNCTION public.audit_notification_mute();

CREATE FUNCTION public.audit_notification_settings() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
BEGIN
  IF public.audit_skip() THEN RETURN NEW; END IF;
  PERFORM public.audit_write('notification_settings_changed', COALESCE(auth.uid(), NEW.id), 'PATCH', 'profile',
    jsonb_build_object('episodes', NEW.setting_notify_episodes, 'movies', NEW.setting_notify_movies,
                       'streaming', NEW.setting_notify_streaming), NEW.id);
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.audit_notification_settings() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_audit_notification_settings
  AFTER UPDATE OF setting_notify_episodes, setting_notify_movies, setting_notify_streaming ON public.profile
  FOR EACH ROW
  WHEN ((OLD.setting_notify_episodes, OLD.setting_notify_movies, OLD.setting_notify_streaming)
        IS DISTINCT FROM (NEW.setting_notify_episodes, NEW.setting_notify_movies, NEW.setting_notify_streaming))
  EXECUTE FUNCTION public.audit_notification_settings();
