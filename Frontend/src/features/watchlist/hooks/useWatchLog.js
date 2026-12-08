import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import { localDay } from "../../../lib/watchActivity.js";
import { seasonFromEpisodes, showFromSeasons, watchRow } from "../../../lib/watchProgress.js";
import { WATCH_LOGGED, announceWatch, fetchShowParts, leaveWatchlists, leaveWatchlistsIfShowCompleted } from "../lib/watchLog.js";

const NO_ENTRIES = [];

async function fetchEntries(profileId, mediaType, tmdbId) {
  const { data } = await supabase
    .from("watch_log")
    .select("id, started_at, watched_at, is_undated")
    .eq("profile_id", profileId)
    .eq("media_type", mediaType)
    .eq("tmdb_id", tmdbId)
    .order("watched_at", { ascending: false, nullsFirst: false });
  return data ?? [];
}

// The watch diary of one title: a movie, show, season or episode. `seasons` is the
// show's season list, needed to tell when its logged parts add up to a whole.
// An entry with no watched_at is still being watched and doesn't count, unless it
// is undated: watched, at a time you don't remember. A rating
// seeds the first entry (lib/watchLog.js) and is never re-seeded, so removing
// every entry is a lasting "unwatch".
export function useWatchLog({ mediaType, tmdbId, showId, seasonNumber, episodeNumber, seasons }, session) {
  const uid = session?.user?.id ?? null;
  const wanted = uid && tmdbId ? `${uid}|${mediaType}|${tmdbId}` : null;
  const parentShowId = mediaType === "show" ? tmdbId : showId;
  const readsParts = mediaType === "show" || mediaType === "season";

  const [diary, setDiary] = useState({ key: null, entries: NO_ENTRIES, parts: NO_ENTRIES });
  const [busy, setBusy] = useState(false);
  const [today] = useState(() => localDay(Date.now()));

  const reload = useCallback(async () => {
    if (!wanted) return;
    const [entries, parts] = await Promise.all([
      fetchEntries(uid, mediaType, tmdbId),
      readsParts && parentShowId ? fetchShowParts(uid, parentShowId) : NO_ENTRIES,
    ]);
    setDiary({ key: wanted, entries, parts });
  }, [wanted, uid, mediaType, tmdbId, readsParts, parentShowId]);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    function handleLogged({ detail }) {
      const isThisTitle = detail.mediaType === mediaType && detail.tmdbId === tmdbId;
      if (!isThisTitle && detail.showId !== tmdbId) return;
      reload();
      const isPart = mediaType === "season" || mediaType === "episode";
      if (isThisTitle && isPart && detail.isNewWatch && uid && seasons) {
        leaveWatchlistsIfShowCompleted(uid, seasons, { mediaType, showId, seasonNumber, episodeNumber });
      }
    }
    window.addEventListener(WATCH_LOGGED, handleLogged);
    return () => window.removeEventListener(WATCH_LOGGED, handleLogged);
  }, [mediaType, tmdbId, showId, seasonNumber, episodeNumber, seasons, uid, reload]);

  const write = useCallback(
    async (request, isFinished) => {
      if (!wanted || busy) return { error: "Busy" };
      setBusy(true);
      const { error } = await request();
      if (!error) {
        if (isFinished) await leaveWatchlists(mediaType, tmdbId);
        announceWatch({ mediaType, tmdbId, showId }, isFinished);
      }
      setBusy(false);
      return { error };
    },
    [wanted, busy, mediaType, tmdbId, showId],
  );

  // No days at all means "watched today"; `isUndated` means at some unknown time.
  const logWatch = useCallback(
    ({ startedAt, finishedAt, isUndated } = {}) => {
      const row = watchRow(uid, { mediaType, tmdbId, showId, seasonNumber, episodeNumber });
      if (startedAt) row.started_at = startedAt;
      if (finishedAt) row.watched_at = finishedAt;
      if (isUndated) row.is_undated = true;
      return write(() => supabase.from("watch_log").insert(row), Boolean(finishedAt) || !startedAt);
    },
    [uid, mediaType, tmdbId, showId, seasonNumber, episodeNumber, write],
  );

  const finishWatch = useCallback(
    (id, finishedAt) => write(() => supabase.from("watch_log").update({ watched_at: finishedAt }).eq("id", id), true),
    [write],
  );

  const removeEntry = useCallback(
    (id) => write(() => supabase.from("watch_log").delete().eq("id", id), false),
    [write],
  );

  const isLoaded = wanted !== null && diary.key === wanted;
  const all = isLoaded ? diary.entries : NO_ENTRIES;
  const entries = useMemo(() => all.filter((entry) => entry.watched_at || entry.is_undated), [all]);
  const unfinished = all.find((entry) => !entry.watched_at && !entry.is_undated) ?? null;

  const fromParts = useMemo(() => {
    if (!isLoaded || !seasons) return null;
    if (mediaType === "show") return showFromSeasons(diary.parts, seasons, today);
    const season = mediaType === "season" && seasons.find((s) => s.season_number === seasonNumber);
    return season ? seasonFromEpisodes(diary.parts, season) : null;
  }, [isLoaded, seasons, mediaType, seasonNumber, diary.parts, today]);

  return {
    mediaType,
    tmdbId,
    entries,
    unfinished,
    fromParts,
    loading: wanted !== null && !isLoaded,
    busy,
    logWatch,
    finishWatch,
    removeEntry,
  };
}
