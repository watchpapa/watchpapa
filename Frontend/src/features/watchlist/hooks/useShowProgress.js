import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import { fetchAll } from "../../../lib/fetchAll.js";
import { apiFetch } from "../../../lib/api.js";
import { localDay } from "../../../lib/watchActivity.js";
import { newEpisodes, seasonsToDate, showProgress } from "../../../lib/watchProgress.js";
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

const PART = "media_type, season_number, episode_number";

// The viewer's record of the show, with the episode air days its marks need.
async function readRecord(show, profileId, showId, today) {
  const [watches, ratings] = await Promise.all([
    readOfShow("watch_log", `${PART}, started_at, watched_at, is_undated, created_at`, profileId, showId),
    readOfShow("user_rating", `${PART}, created_at`, profileId, showId),
  ]);
  const needed = seasonsToDate({ seasons: show.seasons ?? [], lastEpisode: show.last_episode_to_air ?? null, watches, ratings, today });
  const episodeDays = await Promise.all(
    needed.map(async (seasonNumber) => [seasonNumber, (await apiFetch(`/api/content/show/${showId}/season/${seasonNumber}`)).episodes ?? []]),
  );
  return { watches, ratings, episodeDays: new Map(episodeDays) };
}

const NOTHING = { key: null, watches: [], ratings: [], episodeDays: new Map() };

// The progress of the show and of each season, with the episodes that came out
// since the viewer was up to date.
function progressWithNew(diary) {
  const { watched, total, bySeason } = showProgress(diary);
  const seasonsWithNew = [...bySeason].map(([seasonNumber, season]) => [seasonNumber, { ...season, newEpisodes: newEpisodes(diary, seasonNumber) }]);
  return { watched, total, newEpisodes: newEpisodes(diary), bySeason: new Map(seasonsWithNew) };
}

// How far the viewer is through a show (`showProgress` and `newEpisodes`), or null
// when signed out, not read yet or not readable: no count is better than a wrong
// one. `show` is the show as the API gives it.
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
    readRecord(show, profileId, showId, today).then(
      (found) => !cancelled && setRecord({ key: wanted, ...found }),
      () => !cancelled && setRecord(NOTHING),
    );
    return () => {
      cancelled = true;
    };
  }, [wanted, profileId, showId, changes, show, today]);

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
    const { watches, ratings, episodeDays } = record;
    const progress = progressWithNew({ seasons: show.seasons ?? [], lastEpisode: show.last_episode_to_air ?? null, episodeDays, watches, ratings, today });
    return { ...progress, watches, ratings, episodeDays, today };
  }, [wanted, record, show, today]);
}
