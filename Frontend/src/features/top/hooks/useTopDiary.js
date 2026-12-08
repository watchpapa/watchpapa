// Everything the viewer did with the titles of one Top 100 list, read in one go:
// a hundred rows must not each ask the database for themselves.
import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import { apiFetch } from "../../../lib/api.js";
import { fetchAll } from "../../../lib/fetchAll.js";
import { localDay } from "../../../lib/watchActivity.js";
import { showFromSeasons, watchRow } from "../../../lib/watchProgress.js";
import { announceWatch, leaveWatchlists } from "../../watchlist/lib/watchLog.js";
import { addToWatchlist } from "../../watchlist/lib/addToWatchlist.js";

const EMPTY = { ratings: [], watches: [], completedShows: new Map(), lists: [], listedIds: new Set() };

async function readRows(query) {
  const { rows, error } = await fetchAll(query);
  if (error) throw error;
  return rows;
}

// The shows whose season and episode watches add up to all of it, each with the
// day that happened. Only shows with such watches are looked up.
async function readCompletedShows(profileId, ids) {
  const parts = await readRows(() =>
    supabase
      .from("watch_log")
      .select("id, media_type, tmdb_show_id, season_number, episode_number, started_at, watched_at, is_undated")
      .eq("profile_id", profileId)
      .in("tmdb_show_id", ids)
      .order("id"),
  );
  const partsByShow = new Map();
  for (const row of parts) {
    const showId = Number(row.tmdb_show_id);
    partsByShow.set(showId, [...(partsByShow.get(showId) ?? []), row]);
  }
  const completed = await Promise.all(
    [...partsByShow].map(async ([showId, own]) => {
      const show = await apiFetch(`/api/content/show/${showId}`);
      const range = showFromSeasons(own, show.seasons ?? [], localDay(Date.now()));
      return range && [showId, range.to];
    }),
  );
  return new Map(completed.filter(Boolean));
}

async function readDiary(profileId, mediaType, ids) {
  const ofTitles = (table, columns) => () =>
    supabase.from(table).select(columns).eq("profile_id", profileId).eq("media_type", mediaType).in("tmdb_id", ids).order("id");

  const [ratings, watches, lists, items, completedShows] = await Promise.all([
    readRows(ofTitles("user_rating", "tmdb_id, value, created_at, updated_at")),
    readRows(ofTitles("watch_log", "id, tmdb_id, started_at, watched_at, is_undated")),
    readRows(() => supabase.from("watchlist").select("id, name").eq("profile_id", profileId).order("created_at")),
    readRows(() =>
      supabase.from("watchlist_item").select("tmdb_id").eq("media_type", mediaType).eq("watched", false).in("tmdb_id", ids).order("id"),
    ),
    mediaType === "show" ? readCompletedShows(profileId, ids) : new Map(),
  ]);
  return { ratings, watches, completedShows, lists, listedIds: new Set(items.map((item) => Number(item.tmdb_id))) };
}

const orThrow = async (request) => {
  const { error } = await request;
  if (error) throw error;
};

// `titles` are the cards of the list; signed out there is nothing to read.
export function useTopDiary(mediaType, titles, session) {
  const profileId = session?.user?.id ?? null;
  const idList = titles.map((title) => title.id).join(",");
  const wanted = profileId && idList ? `${profileId}|${mediaType}|${idList}` : null;
  const [state, setState] = useState({ key: null, diary: EMPTY, hasFailed: false });
  const [pendingId, setPendingId] = useState(null);
  const [hasSaveFailed, setHasSaveFailed] = useState(false);

  useEffect(() => {
    if (!wanted) return undefined;
    let cancelled = false;
    readDiary(profileId, mediaType, idList.split(",").map(Number)).then(
      (diary) => !cancelled && setState({ key: wanted, diary, hasFailed: false }),
      () => !cancelled && setState({ key: wanted, diary: EMPTY, hasFailed: true }),
    );
    return () => {
      cancelled = true;
    };
  }, [wanted, profileId, mediaType, idList]);

  const isCurrent = wanted !== null && state.key === wanted;
  const diary = isCurrent ? state.diary : EMPTY;

  // Writes, then reads the record again so the row shows what was saved.
  async function save(tmdbId, write) {
    setPendingId(tmdbId);
    setHasSaveFailed(false);
    try {
      await write();
      const fresh = await readDiary(profileId, mediaType, idList.split(",").map(Number));
      setState((old) => (old.key === wanted ? { key: wanted, diary: fresh, hasFailed: false } : old));
    } catch {
      setHasSaveFailed(true);
    } finally {
      setPendingId(null);
    }
  }

  // "Seen it" on a list of all-time greats is rarely about today, so no date.
  const markSeen = (tmdbId) =>
    save(tmdbId, async () => {
      await orThrow(supabase.from("watch_log").insert({ ...watchRow(profileId, { mediaType, tmdbId }), is_undated: true }));
      await leaveWatchlists(mediaType, tmdbId);
      announceWatch({ mediaType, tmdbId }, true);
    });

  const undoSeen = (tmdbId, watchId) => save(tmdbId, () => orThrow(supabase.from("watch_log").delete().eq("id", watchId)));

  const listTitle = (tmdbId) => save(tmdbId, () => addToWatchlist({ profileId, list: diary.lists[0], mediaType, tmdbId }));

  return {
    diary,
    isReady: isCurrent && !state.hasFailed,
    hasFailed: isCurrent && state.hasFailed,
    hasSaveFailed,
    pendingId,
    markSeen,
    undoSeen,
    listTitle,
  };
}
