import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import { fetchAll } from "../../../lib/fetchAll.js";
import { localDay } from "../../../lib/watchActivity.js";
import { showProgress } from "../../../lib/watchProgress.js";
import { WATCH_LOGGED } from "../lib/watchLog.js";

// Everything about one show: the rows of the show itself and of its parts.
async function readOfShow(table, columns, profileId, showId) {
  const { rows, error } = await fetchAll(() =>
    supabase
      .from(table)
      .select(columns)
      .eq("profile_id", profileId)
      .or(`tmdb_show_id.eq.${showId},and(media_type.eq.show,tmdb_id.eq.${showId})`)
      .order("id"),
  );
  if (error) throw error;
  return rows;
}

const NOTHING = { key: null, watches: [], ratings: [] };

// How far the viewer is through a show (`showProgress`), or null when signed out,
// not read yet or not readable: no count is better than a wrong one. `show` is
// the show as the API gives it.
export function useShowProgress(show, session) {
  const profileId = session?.user?.id ?? null;
  const showId = Number(show?.tmdb_id) || null;
  const wanted = profileId && showId ? `${profileId}|${showId}` : null;
  const [record, setRecord] = useState(NOTHING);
  const [changes, setChanges] = useState(0); // watches logged since the page opened
  const [today] = useState(() => localDay(Date.now()));

  useEffect(() => {
    if (!wanted) return undefined;
    let cancelled = false;
    Promise.all([
      readOfShow("watch_log", "media_type, season_number, episode_number, started_at, watched_at, is_undated", profileId, showId),
      readOfShow("user_rating", "media_type, season_number, episode_number, created_at", profileId, showId),
    ]).then(
      ([watches, ratings]) => !cancelled && setRecord({ key: wanted, watches, ratings }),
      () => !cancelled && setRecord(NOTHING),
    );
    return () => {
      cancelled = true;
    };
  }, [wanted, profileId, showId, changes]);

  useEffect(() => {
    function handleLogged({ detail }) {
      const isThisShow = detail.showId === showId || (detail.mediaType === "show" && detail.tmdbId === showId);
      if (isThisShow) setChanges((count) => count + 1);
    }
    window.addEventListener(WATCH_LOGGED, handleLogged);
    return () => window.removeEventListener(WATCH_LOGGED, handleLogged);
  }, [showId]);

  return useMemo(() => {
    if (!wanted || record.key !== wanted) return null;
    const { watches, ratings } = record;
    const progress = showProgress({ seasons: show.seasons ?? [], lastEpisode: show.last_episode_to_air ?? null, watches, ratings, today });
    return { ...progress, watches, ratings, today };
  }, [wanted, record, show, today]);
}
