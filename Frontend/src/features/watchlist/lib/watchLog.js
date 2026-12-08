// Writes to the watch diary that more than one hook needs.
import { supabase } from "../../../lib/supabase.js";
import { fetchAll } from "../../../lib/fetchAll.js";
import { localDay } from "../../../lib/watchActivity.js";
import { catchUpRows, completesShow, showFromSeasons, watchRow } from "../../../lib/watchProgress.js";

// Tells the page that the diary changed, so each part of it can reload.
// `isNewWatch` says a watch was just finished, not removed or only started.
export const WATCH_LOGGED = "watchpapa:watch-logged";

export function announceWatch({ mediaType, tmdbId, showId }, isNewWatch) {
  window.dispatchEvent(new CustomEvent(WATCH_LOGGED, { detail: { mediaType, tmdbId, showId, isNewWatch } }));
}

// A watched movie or show leaves the to-watch lists. A single season or episode
// leaves them alone.
export async function leaveWatchlists(mediaType, tmdbId) {
  if (mediaType !== "movie" && mediaType !== "show") return;
  await supabase.from("watchlist_item").delete().eq("media_type", mediaType).eq("tmdb_id", tmdbId);
  window.dispatchEvent(new CustomEvent("watchpapa:watchlist-item-removed", { detail: { mediaType, tmdbId } }));
}

// Every season and episode watch of one show.
export async function fetchShowParts(profileId, showId) {
  const { rows } = await fetchAll(() =>
    supabase
      .from("watch_log")
      .select("id, media_type, season_number, episode_number, started_at, watched_at, is_undated")
      .eq("profile_id", profileId)
      .eq("tmdb_show_id", showId)
      .order("id"),
  );
  return rows;
}

// The last season or episode of a show makes the whole show watched.
export async function leaveWatchlistsIfShowCompleted(profileId, seasons, target) {
  const parts = await fetchShowParts(profileId, target.showId);
  if (completesShow(parts, seasons, target, localDay(Date.now()))) await leaveWatchlists("show", target.showId);
}

// Logs many parts of a show at once, as watched on `day` or at some unknown time
// (null), and gives back the new rows' ids so it can be undone. The show leaves the
// to-watch lists if that completes it.
export async function logCatchUp(profileId, showId, seasons, targets, day) {
  const rows = catchUpRows(profileId, targets, day, localDay(Date.now()));
  const { data, error } = await supabase.from("watch_log").insert(rows).select("id");
  if (error) throw error;
  const parts = await fetchShowParts(profileId, showId);
  if (showFromSeasons(parts, seasons, localDay(Date.now()))) await leaveWatchlists("show", showId);
  announceWatch({ mediaType: "show", tmdbId: showId }, false);
  return data.map((row) => row.id);
}

export async function removeWatches(showId, ids) {
  const { error } = await supabase.from("watch_log").delete().in("id", ids);
  if (error) throw error;
  announceWatch({ mediaType: "show", tmdbId: showId }, false);
}

// Rating something implies you've watched it: the first rating of a title logs a
// watch of that title, dated today. Does nothing if it has any entry already, a
// show you are still watching included.
export async function ensureWatchLogSeed(target, profileId) {
  if (!profileId) return;

  const { count } = await supabase
    .from("watch_log")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .eq("media_type", target.mediaType)
    .eq("tmdb_id", target.tmdbId);
  if (count) return;

  const { error } = await supabase.from("watch_log").insert(watchRow(profileId, target));
  if (!error) announceWatch(target, true);
}

// "Watched" without a date: closes the watch you are in the middle of, if there
// is one, or else logs today.
export async function finishOrLogToday({ mediaType, tmdbId }, profileId) {
  const { data, error } = await supabase
    .from("watch_log")
    .update({ watched_at: localDay(Date.now()) })
    .eq("profile_id", profileId)
    .eq("media_type", mediaType)
    .eq("tmdb_id", tmdbId)
    .is("watched_at", null)
    .eq("is_undated", false)
    .select("id");
  if (error || data.length > 0) return { error };
  return supabase.from("watch_log").insert(watchRow(profileId, { mediaType, tmdbId }));
}
