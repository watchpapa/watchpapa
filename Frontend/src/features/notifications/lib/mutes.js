// The titles a user wants no notifications about.
import { supabase } from "../../../lib/supabase.js";

export const muteTitle = (profileId, { media_type: mediaType, tmdb_id: tmdbId }) =>
  supabase.from("notification_mute").insert({ profile_id: profileId, media_type: mediaType, tmdb_id: tmdbId });

export const unmuteTitle = (profileId, { media_type: mediaType, tmdb_id: tmdbId }) =>
  supabase.from("notification_mute").delete().eq("profile_id", profileId).eq("media_type", mediaType).eq("tmdb_id", tmdbId);
