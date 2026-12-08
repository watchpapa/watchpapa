import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import { localDay, mergeActivity, watchStats } from "../../../lib/watchActivity.js";
import { RATING_ROW_SELECT } from "./useProfileRatings.js";

// Enough of the newest ratings to fill the recent list under any of its tabs.
const RECENT_RATINGS = 30;
// The most rows one request returns, so a long diary is read in pages.
const WATCH_PAGE_SIZE = 1000;

async function fetchRecentRatings(profileId) {
  const { data } = await supabase
    .from("user_rating")
    .select(RATING_ROW_SELECT)
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false })
    .limit(RECENT_RATINGS);
  return data ?? [];
}

async function fetchWatches(profileId) {
  const rows = [];
  for (let from = 0; ; from += WATCH_PAGE_SIZE) {
    const { data } = await supabase
      .from("watch_log")
      .select("id, media_type, tmdb_id, watched_at, created_at")
      .eq("profile_id", profileId)
      .order("watched_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + WATCH_PAGE_SIZE - 1);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < WATCH_PAGE_SIZE) return rows;
  }
}

// What a profile did lately. Pass `watchesOf` only for your own profile: the
// database lets nobody else read a watch diary.
export function useProfileActivity({ ratingsOf, watchesOf }) {
  const [state, setState] = useState({ ratings: [], watches: null, owner: null });
  // The day the page was opened: the figures are counted against it.
  const [today] = useState(() => localDay(Date.now()));
  const wanted = `${ratingsOf}|${watchesOf}`;

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      ratingsOf ? fetchRecentRatings(ratingsOf) : [],
      watchesOf ? fetchWatches(watchesOf) : null,
    ]).then(([ratings, watches]) => {
      if (!cancelled) setState({ ratings, watches, owner: `${ratingsOf}|${watchesOf}` });
    });
    return () => {
      cancelled = true;
    };
  }, [ratingsOf, watchesOf]);

  const isLoading = state.owner !== wanted;
  // Another profile's rows must not show while this one's are on the way.
  const entries = useMemo(() => (isLoading ? [] : mergeActivity(state.ratings, state.watches ?? [])), [state, isLoading]);
  const stats = useMemo(() => (!isLoading && state.watches ? watchStats(state.watches, today) : null), [state, isLoading, today]);

  return { entries, watchStats: stats, loading: isLoading };
}
