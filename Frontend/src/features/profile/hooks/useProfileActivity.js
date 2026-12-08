import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import { localDay, mergeActivity, streakRuns, watchStats } from "../../../lib/watchActivity.js";
import { RATING_ROW_SELECT } from "./useProfileRatings.js";

// Enough of the newest ratings to fill the recent list under any of its tabs.
const RECENT_RATINGS = 30;
// The most rows one request returns, so a long history is read in pages.
const PAGE_SIZE = 1000;

const ratingsQuery = (profileId) =>
  supabase
    .from("user_rating")
    .select(RATING_ROW_SELECT)
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

const watchesQuery = (profileId) =>
  supabase
    .from("watch_log")
    .select("id, media_type, tmdb_id, tmdb_show_id, season_number, episode_number, watched_at, created_at, is_undated")
    .eq("profile_id", profileId)
    // A show or season you are still watching is no watch yet. An undated one is.
    .or("watched_at.not.is.null,is_undated.is.true")
    .order("watched_at", { ascending: false })
    .order("id", { ascending: false });

async function fetchAll(query) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data } = await query().range(from, from + PAGE_SIZE - 1);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) return rows;
  }
}

async function fetchRecent(query) {
  const { data } = await query().limit(RECENT_RATINGS);
  return data ?? [];
}

// What a profile did, lately or (`isComplete`) ever. Pass `watchesOf` only for
// your own profile: the database lets nobody else read a watch diary.
export function useProfileActivity({ ratingsOf, watchesOf, isComplete = false }) {
  const [state, setState] = useState({ ratings: [], watches: null, owner: null });
  // The day the page was opened: the figures are counted against it.
  const [today] = useState(() => localDay(Date.now()));
  const wanted = `${ratingsOf}|${watchesOf}`;

  useEffect(() => {
    let cancelled = false;
    const readRatings = isComplete ? fetchAll : fetchRecent;
    Promise.all([
      ratingsOf ? readRatings(() => ratingsQuery(ratingsOf)) : [],
      watchesOf ? fetchAll(() => watchesQuery(watchesOf)) : null,
    ]).then(([ratings, watches]) => {
      if (!cancelled) setState({ ratings, watches, owner: `${ratingsOf}|${watchesOf}` });
    });
    return () => {
      cancelled = true;
    };
  }, [ratingsOf, watchesOf, isComplete]);

  const isLoading = state.owner !== wanted;
  // Another profile's rows must not show while this one's are on the way.
  const entries = useMemo(() => (isLoading ? [] : mergeActivity(state.ratings, state.watches ?? [])), [state, isLoading]);
  const stats = useMemo(() => (!isLoading && state.watches ? watchStats(state.watches, today) : null), [state, isLoading, today]);

  const streaks = useMemo(
    () => (!isLoading && state.watches ? streakRuns(state.watches.map((row) => row.watched_at).filter(Boolean), today) : []),
    [state, isLoading, today],
  );

  return { entries, watchStats: stats, streaks, loading: isLoading };
}
