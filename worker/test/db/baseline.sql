-- The one table the migrations alter but never create: public.profile.
-- A trimmed copy of the Supabase schema export (the "copy schema as SQL" output, taken
-- 2026-11-18, state after migration 048). Two changes to make it runnable: the export
-- prints array columns as plain "ARRAY", here they have their element types
-- (text[] / integer[], read from the defaults). Nothing else of the export is loaded:
-- these tests only need profile, and watch_log comes from the real migration 038.
-- user_block (added 2026-11-18 for the insights repo tests) is copied from migration 020
-- without its policies, indexes and triggers: the repo only reads the two ids.

CREATE TABLE public.profile (
  id uuid NOT NULL,
  username text UNIQUE CHECK (length(username) < 50),
  date_of_birth date,
  is_adult boolean NOT NULL DEFAULT false,
  role bigint NOT NULL DEFAULT '0'::bigint,
  created_at timestamp with time zone NOT NULL DEFAULT (now() AT TIME ZONE 'utc'::text),
  updated_at timestamp with time zone,
  deleted_at timestamp with time zone,
  setting_display_adult_content boolean NOT NULL DEFAULT false,
  referral_code text UNIQUE,
  username_changed_at timestamp with time zone,
  bio text CHECK (char_length(bio) <= 200),
  is_private boolean NOT NULL DEFAULT false,
  setting_allow_profile_share boolean NOT NULL DEFAULT false,
  email_marketing_opt_in boolean DEFAULT false,
  setting_language text NOT NULL DEFAULT 'en-US'::text CHECK (setting_language ~ '^[a-z]{2}-[A-Z]{2}$'::text),
  setting_title_mode text NOT NULL DEFAULT 'translated'::text CHECK (setting_title_mode = ANY (ARRAY['translated'::text, 'native_original'::text])),
  setting_region text CHECK (setting_region IS NULL OR setting_region ~ '^[A-Z]{2}$'::text),
  setting_watch_regions text[] NOT NULL DEFAULT '{}'::text[] CHECK (cardinality(setting_watch_regions) <= 5),
  setting_watch_providers integer[] NOT NULL DEFAULT '{}'::integer[] CHECK (cardinality(setting_watch_providers) <= 60),
  avatar_type text NOT NULL DEFAULT 'default'::text CHECK (avatar_type = ANY (ARRAY['default'::text, 'poster'::text, 'upload'::text])),
  avatar_poster_media_type text CHECK (avatar_poster_media_type IS NULL OR (avatar_poster_media_type = ANY (ARRAY['movie'::text, 'show'::text]))),
  avatar_poster_tmdb_id integer,
  avatar_poster_path text,
  avatar_upload_path text,
  setting_home_row_order text[] NOT NULL DEFAULT '{}'::text[] CHECK (cardinality(setting_home_row_order) <= 20),
  setting_home_hidden_rows text[] NOT NULL DEFAULT '{}'::text[] CHECK (cardinality(setting_home_hidden_rows) <= 20),
  setting_blur_nsfw_posters boolean NOT NULL DEFAULT true,
  setting_show_adult_tab boolean NOT NULL DEFAULT false,
  banner_favourite_position smallint CHECK (banner_favourite_position IS NULL OR banner_favourite_position >= 1 AND banner_favourite_position <= 5),
  banner_crop jsonb CHECK (banner_crop IS NULL OR jsonb_typeof(banner_crop) = 'object'::text AND jsonb_typeof(banner_crop -> 'x'::text) = 'number'::text AND jsonb_typeof(banner_crop -> 'y'::text) = 'number'::text AND jsonb_typeof(banner_crop -> 'width'::text) = 'number'::text AND jsonb_typeof(banner_crop -> 'height'::text) = 'number'::text),
  setting_bottom_tab_middle text NOT NULL DEFAULT 'services'::text CHECK (setting_bottom_tab_middle = ANY (ARRAY['search'::text, 'services'::text])),
  CONSTRAINT profile_pkey PRIMARY KEY (id),
  CONSTRAINT profile_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id)
);

CREATE TABLE public.user_block (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  blocker_id uuid NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profile(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT (now() AT TIME ZONE 'utc'::text),
  CONSTRAINT user_block_no_self CHECK (blocker_id <> blocked_id),
  UNIQUE (blocker_id, blocked_id)
);
