import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import { fetchAll } from "../../../lib/fetchAll.js";
import { apiFetch } from "../../../lib/api.js";
import { localDay } from "../../../lib/watchActivity.js";
import { seasonsToDate, showProgress, watchRow } from "../../../lib/watchProgress.js";
import { episodeAfter, episodesAhead, isNewEpisode, nextPlaces, startedShows } from "../../../lib/continueWatching.js";
import { announceWatch, leaveWatchlistsIfShowCompleted } from "../../watchlist/lib/watchLog.js";

const CARDS_SHOWN = 10;
// Each show looked at costs a show page and a season list, and a recent one can have
// nothing left to watch: they are looked at ten at a time, at most this many.
const SHOWS_TO_CHECK = 20;
const COLUMNS = "media_type, tmdb_id, tmdb_show_id, season_number, episode_number, created_at";
const OF_SHOWS = ["show", "season", "episode"];

// What was shown last, so coming back to Home does not start empty.
let lastShown = { key: null, cards: [] };

async function readAll(query) {
  const { rows, error } = await fetchAll(query);
  if (error) throw error;
  return rows;
}

const diaryRows = (table, columns, profileId) =>
  readAll(() => supabase.from(table).select(columns).eq("profile_id", profileId).in("media_type", OF_SHOWS).order("id"));

async function readShows(profileId) {
  const [watches, ratings, stopped] = await Promise.all([
    diaryRows("watch_log", `${COLUMNS}, started_at, watched_at, is_undated`, profileId),
    diaryRows("user_rating", COLUMNS, profileId),
    readAll(() => supabase.from("stopped_show").select("tmdb_id").eq("profile_id", profileId).order("tmdb_id")),
  ]);
  return startedShows(watches, ratings, new Set(stopped.map((row) => row.tmdb_id))).slice(0, SHOWS_TO_CHECK);
}

// The card of one show, or null when there is nothing left of it to watch.
async function cardFor({ showId, watches, ratings }, today) {
  const show = await apiFetch(`/api/content/show/${showId}`);
  // One season can be needed both to date a mark and to find the next episode.
  const lists = new Map();
  const seasonList = (seasonNumber) => {
    if (!lists.has(seasonNumber)) lists.set(seasonNumber, apiFetch(`/api/content/show/${showId}/season/${seasonNumber}`));
    return lists.get(seasonNumber);
  };
  const diary = { seasons: show.seasons ?? [], lastEpisode: show.last_episode_to_air ?? null, watches, ratings, today };
  const marked = await Promise.all(seasonsToDate(diary).map(async (n) => [n, (await seasonList(n)).episodes ?? []]));
  diary.episodeDays = new Map(marked);

  for (const place of nextPlaces(diary)) {
    const episodes = (await seasonList(place.seasonNumber)).episodes ?? [];
    const episode = episodeAfter(episodes, place.after, today);
    if (!episode) continue;
    const { watched, total } = showProgress(diary);
    const left = episodesAhead(diary, place, episodes);
    return { showId, show, episode, seasonNumber: place.seasonNumber, watched, total, left, isNew: isNewEpisode(episode, today), watches, ratings };
  }
  return null;
}

async function loadCards(profileId, today) {
  const shows = await readShows(profileId);
  const cards = [];
  for (let start = 0; start < shows.length && cards.length < CARDS_SHOWN; start += CARDS_SHOWN) {
    // One show that cannot be read must not empty the row.
    const batch = await Promise.all(shows.slice(start, start + CARDS_SHOWN).map((show) => cardFor(show, today).catch(() => null)));
    cards.push(...batch.filter(Boolean));
  }
  return cards.slice(0, CARDS_SHOWN);
}

// The next episode of each show you are part way through, and the two things you can
// say about it: watched, or not watching this any more. `undo` takes back the last one.
export function useContinueWatching(session, { showAdult, localeKey, isShown }) {
  const profileId = session?.user?.id ?? null;
  const key = profileId && isShown ? `${profileId}|${localeKey}` : null;
  const [state, setState] = useState(lastShown);
  const [busyShowId, setBusyShowId] = useState(null);
  const [lastAction, setLastAction] = useState(null);
  const [today] = useState(() => localDay(Date.now()));

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    loadCards(profileId, today).then(
      (cards) => {
        if (cancelled) return;
        lastShown = { key, cards };
        setState(lastShown);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [key, profileId, today]);

  // Puts a show's card where it was, replaces it, or takes it away (`card` null).
  const place = useCallback((showId, card, index) => {
    setState((current) => {
      const others = current.cards.filter((each) => each.showId !== showId);
      const at = current.cards.findIndex((each) => each.showId === showId);
      const slot = at < 0 ? index : at;
      const cards = card ? [...others.slice(0, slot), card, ...others.slice(slot)] : others;
      lastShown = { ...current, cards };
      return lastShown;
    });
  }, []);

  const act = useCallback(
    async (card, request) => {
      setBusyShowId(card.showId);
      const index = state.cards.findIndex((each) => each.showId === card.showId);
      try {
        const { next, action } = await request();
        place(card.showId, next, index);
        setLastAction({ ...action, card, index });
      } catch {
        setLastAction({ failed: true });
      }
      setBusyShowId(null);
    },
    [state.cards, place],
  );

  const markWatched = useCallback(
    (card) =>
      act(card, async () => {
        const { showId, seasonNumber, episode, show } = card;
        const target = { mediaType: "episode", tmdbId: episode.id, showId, seasonNumber, episodeNumber: episode.episode_number };
        const { data, error } = await supabase.from("watch_log").insert(watchRow(profileId, target)).select(`id, ${COLUMNS}, started_at, watched_at, is_undated`).single();
        if (error) throw error;
        announceWatch(target, true);
        await leaveWatchlistsIfShowCompleted(profileId, show.seasons ?? [], target);
        const next = await cardFor({ showId, watches: [...card.watches, data], ratings: card.ratings }, today);
        return { next, action: { watchId: data.id } };
      }),
    [act, profileId, today],
  );

  const stopWatching = useCallback(
    (card) =>
      act(card, async () => {
        const { error } = await supabase.from("stopped_show").insert({ profile_id: profileId, tmdb_id: card.showId });
        if (error) throw error;
        return { next: null, action: { isStop: true } };
      }),
    [act, profileId],
  );

  const undo = useCallback(async () => {
    const { card, index, watchId, isStop } = lastAction;
    const { error } = isStop
      ? await supabase.from("stopped_show").delete().eq("profile_id", profileId).eq("tmdb_id", card.showId)
      : await supabase.from("watch_log").delete().eq("id", watchId);
    if (error) {
      setLastAction({ failed: true });
      return;
    }
    if (!isStop) announceWatch({ mediaType: "episode", tmdbId: card.episode.id, showId: card.showId }, false);
    place(card.showId, card, index);
    setLastAction(null);
  }, [lastAction, profileId, place]);

  const cards = key && state.key === key ? state.cards.filter((card) => showAdult || !card.show.adult) : [];
  return { cards, busyShowId, lastAction, markWatched, stopWatching, undo };
}
