// Putting a title on a watchlist, for every button that does it.
import { supabase } from "../../../lib/supabase.js";

const DEFAULT_LIST_NAME = "My Watchlist";

// Adds to `list`, or to a first list created for it when the user has none.
// Returns the list used and the new item's id; throws what the database refuses.
export async function addToWatchlist({ profileId, list, mediaType, tmdbId }) {
  let target = list;
  if (!target) {
    const { data, error } = await supabase.from("watchlist").insert({ profile_id: profileId, name: DEFAULT_LIST_NAME }).select("id, name").single();
    if (error) throw error;
    target = data;
  }
  // Upsert, not insert: a pre-migration watched=true row may still occupy this
  // (watchlist_id, media_type, tmdb_id) slot, and re-adding clears it.
  const { data: item, error } = await supabase
    .from("watchlist_item")
    .upsert({ watchlist_id: target.id, media_type: mediaType, tmdb_id: tmdbId, watched: false }, { onConflict: "watchlist_id,media_type,tmdb_id" })
    .select("id")
    .single();
  if (error) throw error;
  return { list: target, itemId: item.id };
}
