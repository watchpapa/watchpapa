// Used by:
// - Frontend/src/pages/app/AppHomePage.jsx
//
// Home rows come from the watchpapa Worker (TMDB popular / discover-upcoming).
// Follow state + toggles stay in Supabase, keyed by tmdb_id.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import { apiFetch } from "../../../lib/api.js";
import { followBlock } from "../../../lib/followGate.js";
import { listKey, readList, writeList } from "../../../lib/listCache.js";
import { usePreferences } from "../../preferences/PreferencesContext.jsx";
import { useSuggestionSeeds } from "./useSuggestionSeeds.js";

function formatReleaseLabel(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function cardToItem(c, followedSet) {
  return {
    id: c.id,
    type: c.type,
    title: c.title,
    posterPath: c.poster_path ?? null,
    backdropPath: c.backdrop_path ?? null,
    overview: c.overview ?? "",
    tmdbPopularity: c.tmdb_popularity ?? 0,
    genreIds: c.genre_ids ?? [],
    isFollowing: followedSet.has(c.id),
    date: c.date ?? null,
    followBlockedLabel: followBlock(c.type, c),
    nsfw: Boolean(c.nsfw),
  };
}

async function fetchList(kind, page, includeAdult) {
  const q = new URLSearchParams({ page: String(page) });
  if (includeAdult) q.set("include_adult", "true");
  const { results, total_pages } = await apiFetch(`/api/content/list/${kind}?${q}`);
  return { results: results ?? [], totalPages: total_pages ?? 1 };
}

async function fetchMyServicesPage(type, page, includeAdult, providersKey, region) {
  const q = new URLSearchParams({
    page: String(page),
    with_watch_providers: providersKey,
    watch_region: region,
    with_watch_monetization_types: "flatrate|free|ads",
  });
  if (includeAdult) q.set("include_adult", "true");
  const { results, total_pages } = await apiFetch(`/api/content/discover/${type}?${q}`);
  return { results: results ?? [], totalPages: total_pages ?? 1 };
}

export function useHomeData(session, showAdult = false) {
  const { watchProviders, effectiveWatchRegions, localeKey } = usePreferences();
  const myServicesRegion = effectiveWatchRegions[0] ?? null;
  const providersKey = watchProviders.slice().sort((a, b) => a - b).join("|");

  const { items: seedItems, exclude: seedExclude, loaded: seedsLoaded } = useSuggestionSeeds(session);

  // Two snapshot keys: the core rows (popular / coming soon / my services) are
  // independent of the recommendation seeds; the "Suggested" rows also key on a
  // seed signature so rating something refreshes them.
  const coreKey = listKey("home", {
    uid: session?.user?.id ?? "anon",
    showAdult,
    localeKey,
    providersKey,
    region: myServicesRegion ?? "",
  });
  const seedSig = seedsLoaded ? `${seedItems.map((s) => `${s.type}:${s.id}`).join(",")}#${seedExclude.length}` : "pending";
  const sugKey = `${coreKey}::sug=${seedSig}`;
  const coreSeed = readList(coreKey);
  const sugSeed = readList(sugKey);

  const [movieCards, setMovieCards] = useState(() => coreSeed?.movieCards ?? []);
  const [showCards, setShowCards] = useState(() => coreSeed?.showCards ?? []);
  const [comingSoon, setComingSoon] = useState(() => coreSeed?.comingSoon ?? []);
  const [followedMovieIds, setFollowedMovieIds] = useState(() => coreSeed?.followedMovieIds ?? new Set());
  const [followedShowIds, setFollowedShowIds] = useState(() => coreSeed?.followedShowIds ?? new Set());
  const [isLoading, setIsLoading] = useState(coreSeed === undefined);
  const [error, setError] = useState(null);
  const [followLimitError, setFollowLimitError] = useState(null);

  const [moviePage, setMoviePage] = useState(() => coreSeed?.moviePage ?? 1);
  const [showPage, setShowPage] = useState(() => coreSeed?.showPage ?? 1);
  const [movieTotal, setMovieTotal] = useState(() => coreSeed?.movieTotal ?? 1);
  const [showTotal, setShowTotal] = useState(() => coreSeed?.showTotal ?? 1);
  const [popularCount, setPopularCount] = useState(() => coreSeed?.popularCount ?? 20);
  const [busy, setBusy] = useState({ movies: false, shows: false, popular: false, myServices: false });

  const [myServicesMovieCards, setMyServicesMovieCards] = useState(() => coreSeed?.myServicesMovieCards ?? []);
  const [myServicesShowCards, setMyServicesShowCards] = useState(() => coreSeed?.myServicesShowCards ?? []);
  const [myServicesMoviePage, setMyServicesMoviePage] = useState(() => coreSeed?.myServicesMoviePage ?? 1);
  const [myServicesShowPage, setMyServicesShowPage] = useState(() => coreSeed?.myServicesShowPage ?? 1);
  const [myServicesMovieTotal, setMyServicesMovieTotal] = useState(() => coreSeed?.myServicesMovieTotal ?? 1);
  const [myServicesShowTotal, setMyServicesShowTotal] = useState(() => coreSeed?.myServicesShowTotal ?? 1);
  const [myServicesCount, setMyServicesCount] = useState(() => coreSeed?.myServicesCount ?? 20);

  const [suggestedCards, setSuggestedCards] = useState(() => sugSeed?.suggestedCards ?? []);
  const [suggestedOnServicesCards, setSuggestedOnServicesCards] = useState(() => sugSeed?.suggestedOnServicesCards ?? []);
  const [loadingSuggested, setLoadingSuggested] = useState(false);
  const [suggestedPage, setSuggestedPage] = useState(() => sugSeed?.suggestedPage ?? 1);
  const [suggestedOnServicesPage, setSuggestedOnServicesPage] = useState(() => sugSeed?.suggestedOnServicesPage ?? 1);
  const [hasMoreSuggested, setHasMoreSuggested] = useState(() => sugSeed?.hasMoreSuggested ?? false);
  const [hasMoreSuggestedOnServices, setHasMoreSuggestedOnServices] = useState(() => sugSeed?.hasMoreSuggestedOnServices ?? false);
  const [loadingMoreSuggested, setLoadingMoreSuggested] = useState(false);
  const [loadingMoreSuggestedOnServices, setLoadingMoreSuggestedOnServices] = useState(false);
  // Every id shown so far in either suggested row, across pages — folded into
  // `exclude` on every /recommendations call so paginating never repeats a
  // title (the endpoint is stateless/per-user, never edge-cached; see
  // worker/src/routes/content.js POST /recommendations).
  const shownSuggestedIdsRef = useRef(new Set(sugSeed?.shownSuggestedIds ?? []));

  const fetchRecommendations = useCallback(
    (page) => {
      const body = {
        items: seedItems,
        exclude: [
          ...seedExclude,
          ...[...shownSuggestedIdsRef.current].map((key) => {
            const [type, rawId] = key.split(":");
            return { type, id: Number(rawId) };
          }),
        ],
        page,
      };
      if (providersKey && myServicesRegion) {
        body.providers = watchProviders;
        body.watchRegion = myServicesRegion;
      }
      return apiFetch("/api/content/recommendations", { method: "POST", body: JSON.stringify(body) });
    },
    [seedItems, seedExclude, providersKey, myServicesRegion, watchProviders],
  );

  useEffect(() => {
    let cancelled = false;

    // Warm snapshot (Back nav): restore the core rows, refresh only follow state.
    const warm = readList(coreKey);
    if (warm) {
      setMovieCards(warm.movieCards);
      setShowCards(warm.showCards);
      setComingSoon(warm.comingSoon);
      setMoviePage(warm.moviePage);
      setShowPage(warm.showPage);
      setMovieTotal(warm.movieTotal);
      setShowTotal(warm.showTotal);
      setPopularCount(warm.popularCount);
      setMyServicesMovieCards(warm.myServicesMovieCards);
      setMyServicesShowCards(warm.myServicesShowCards);
      setMyServicesMoviePage(warm.myServicesMoviePage);
      setMyServicesShowPage(warm.myServicesShowPage);
      setMyServicesMovieTotal(warm.myServicesMovieTotal);
      setMyServicesShowTotal(warm.myServicesShowTotal);
      setMyServicesCount(warm.myServicesCount);
      setFollowedMovieIds(warm.followedMovieIds);
      setFollowedShowIds(warm.followedShowIds);
      setIsLoading(false);
      if (session?.user?.id) {
        Promise.all([
          supabase.from("user_followed_movies").select("tmdb_id").eq("profile_id", session.user.id),
          supabase.from("user_followed_shows").select("tmdb_id").eq("profile_id", session.user.id),
        ]).then(([fm, fs]) => {
          if (cancelled) return;
          if (fm.data) setFollowedMovieIds(new Set(fm.data.map((r) => Number(r.tmdb_id))));
          if (fs.data) setFollowedShowIds(new Set(fs.data.map((r) => Number(r.tmdb_id))));
        });
      }
      return () => {
        cancelled = true;
      };
    }

    (async () => {
      setIsLoading(true);
      try {
        const [mv, sh, csMv, csSh] = await Promise.all([
          fetchList("movies-popular", 1, showAdult),
          fetchList("shows-popular", 1, showAdult),
          apiFetch(`/api/content/discover/movie?upcoming=1${showAdult ? "&include_adult=true" : ""}`),
          apiFetch(`/api/content/discover/tv?upcoming=1${showAdult ? "&include_adult=true" : ""}`),
        ]);
        if (cancelled) return;
        setMovieCards(mv.results);
        setShowCards(sh.results);
        setMovieTotal(mv.totalPages);
        setShowTotal(sh.totalPages);
        setMoviePage(1);
        setShowPage(1);
        setPopularCount(20);
        setComingSoon([...(csMv.results ?? []), ...(csSh.results ?? [])]);

        if (session?.user?.id) {
          const [fm, fs] = await Promise.all([
            supabase.from("user_followed_movies").select("tmdb_id").eq("profile_id", session.user.id),
            supabase.from("user_followed_shows").select("tmdb_id").eq("profile_id", session.user.id),
          ]);
          if (!cancelled) {
            setFollowedMovieIds(new Set((fm.data ?? []).map((r) => Number(r.tmdb_id))));
            setFollowedShowIds(new Set((fs.data ?? []).map((r) => Number(r.tmdb_id))));
          }
        }
      } catch (e) {
        if (!cancelled) setError(e.message);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coreKey]);

  // "Popular on my streamings" — independent of the fetch above, only runs
  // once the user has picked at least one provider (Pro+ only, see
  // SettingsPage) and a watch region.
  useEffect(() => {
    if (readList(coreKey)) return undefined; // warm — restored by the main effect
    if (!providersKey || !myServicesRegion) {
      setMyServicesMovieCards([]);
      setMyServicesShowCards([]);
      setMyServicesMoviePage(1);
      setMyServicesShowPage(1);
      setMyServicesMovieTotal(1);
      setMyServicesShowTotal(1);
      setMyServicesCount(20);
      return;
    }
    let cancelled = false;
    (async () => {
      setBusy((b) => ({ ...b, myServices: true }));
      try {
        const [mv, sh] = await Promise.all([
          fetchMyServicesPage("movie", 1, showAdult, providersKey, myServicesRegion),
          fetchMyServicesPage("tv", 1, showAdult, providersKey, myServicesRegion),
        ]);
        if (cancelled) return;
        setMyServicesMovieCards(mv.results);
        setMyServicesShowCards(sh.results);
        setMyServicesMoviePage(1);
        setMyServicesShowPage(1);
        setMyServicesMovieTotal(mv.totalPages);
        setMyServicesShowTotal(sh.totalPages);
        setMyServicesCount(20);
      } catch {
        if (!cancelled) {
          setMyServicesMovieCards([]);
          setMyServicesShowCards([]);
        }
      } finally {
        if (!cancelled) setBusy((b) => ({ ...b, myServices: false }));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coreKey]);

  // "Suggested for you" — seeded from the user's own ratings + watched
  // watchlist items (useSuggestionSeeds), aggregated server-side by
  // /api/content/recommendations. No taste signal yet (new user, or logged
  // out) -> no seeds -> row stays empty and simply doesn't render.
  useEffect(() => {
    if (!seedsLoaded) return undefined; // seeds still loading — don't thrash the row
    if (readList(sugKey)) return undefined; // warm — suggested rows restored from the snapshot
    if (seedItems.length === 0) {
      setSuggestedCards([]);
      setSuggestedOnServicesCards([]);
      setSuggestedPage(1);
      setSuggestedOnServicesPage(1);
      setHasMoreSuggested(false);
      setHasMoreSuggestedOnServices(false);
      shownSuggestedIdsRef.current = new Set();
      return undefined;
    }
    let cancelled = false;
    shownSuggestedIdsRef.current = new Set();
    (async () => {
      setLoadingSuggested(true);
      try {
        const { results, resultsOnMyServices } = await fetchRecommendations(1);
        if (cancelled) return;
        for (const c of results ?? []) shownSuggestedIdsRef.current.add(`${c.type}:${c.id}`);
        for (const c of resultsOnMyServices ?? []) shownSuggestedIdsRef.current.add(`${c.type}:${c.id}`);
        setSuggestedCards(results ?? []);
        setSuggestedOnServicesCards(resultsOnMyServices ?? []);
        setSuggestedPage(1);
        setSuggestedOnServicesPage(1);
        setHasMoreSuggested((results?.length ?? 0) > 0);
        setHasMoreSuggestedOnServices((resultsOnMyServices?.length ?? 0) > 0);
      } catch {
        if (!cancelled) {
          setSuggestedCards([]);
          setSuggestedOnServicesCards([]);
          setHasMoreSuggested(false);
          setHasMoreSuggestedOnServices(false);
        }
      } finally {
        if (!cancelled) setLoadingSuggested(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sugKey, seedsLoaded, seedItems, seedExclude, providersKey, myServicesRegion, showAdult, watchProviders, fetchRecommendations]);

  const loadMoreSuggested = useCallback(async () => {
    if (loadingMoreSuggested || !hasMoreSuggested) return;
    setLoadingMoreSuggested(true);
    try {
      const nextPage = suggestedPage + 1;
      const { results } = await fetchRecommendations(nextPage);
      for (const c of results ?? []) shownSuggestedIdsRef.current.add(`${c.type}:${c.id}`);
      setSuggestedCards((prev) => [...prev, ...(results ?? [])]);
      setSuggestedPage(nextPage);
      setHasMoreSuggested((results?.length ?? 0) > 0);
    } catch {
      setHasMoreSuggested(false);
    } finally {
      setLoadingMoreSuggested(false);
    }
  }, [loadingMoreSuggested, hasMoreSuggested, suggestedPage, fetchRecommendations]);

  const loadMoreSuggestedOnServices = useCallback(async () => {
    if (loadingMoreSuggestedOnServices || !hasMoreSuggestedOnServices) return;
    setLoadingMoreSuggestedOnServices(true);
    try {
      const nextPage = suggestedOnServicesPage + 1;
      const { resultsOnMyServices } = await fetchRecommendations(nextPage);
      for (const c of resultsOnMyServices ?? []) shownSuggestedIdsRef.current.add(`${c.type}:${c.id}`);
      setSuggestedOnServicesCards((prev) => [...prev, ...(resultsOnMyServices ?? [])]);
      setSuggestedOnServicesPage(nextPage);
      setHasMoreSuggestedOnServices((resultsOnMyServices?.length ?? 0) > 0);
    } catch {
      setHasMoreSuggestedOnServices(false);
    } finally {
      setLoadingMoreSuggestedOnServices(false);
    }
  }, [loadingMoreSuggestedOnServices, hasMoreSuggestedOnServices, suggestedOnServicesPage, fetchRecommendations]);

  const toggleFollow = useCallback(
    async (type, id) => {
      if (!session?.user?.id || !id) return;
      const table = type === "movie" ? "user_followed_movies" : "user_followed_shows";
      const setter = type === "movie" ? setFollowedMovieIds : setFollowedShowIds;
      const current = type === "movie" ? followedMovieIds : followedShowIds;
      const wasFollowing = current.has(id);

      setter((prev) => {
        const next = new Set(prev);
        wasFollowing ? next.delete(id) : next.add(id);
        return next;
      });

      const { error: writeError } = wasFollowing
        ? await supabase.from(table).delete().eq("profile_id", session.user.id).eq("tmdb_id", id)
        : await supabase.from(table).insert({ profile_id: session.user.id, tmdb_id: id });

      if (writeError) {
        if (writeError.message?.includes("FOLLOW_LIMIT_REACHED")) {
          setFollowLimitError(writeError.message.replace("FOLLOW_LIMIT_REACHED: ", ""));
        }
        setter((prev) => {
          const next = new Set(prev);
          wasFollowing ? next.add(id) : next.delete(id);
          return next;
        });
      }
    },
    [session?.user?.id, followedMovieIds, followedShowIds],
  );

  const loadMore = useCallback(
    async (which) => {
      if (busy[which]) return;
      setBusy((b) => ({ ...b, [which]: true }));
      try {
        if (which === "movies" && moviePage < movieTotal) {
          const { results } = await fetchList("movies-popular", moviePage + 1, showAdult);
          setMovieCards((prev) => [...prev, ...results]);
          setMoviePage((p) => p + 1);
        } else if (which === "shows" && showPage < showTotal) {
          const { results } = await fetchList("shows-popular", showPage + 1, showAdult);
          setShowCards((prev) => [...prev, ...results]);
          setShowPage((p) => p + 1);
        } else if (which === "popular") {
          // Pull one more page of each so the merged list can grow.
          const tasks = [];
          if (moviePage < movieTotal) tasks.push(fetchList("movies-popular", moviePage + 1, showAdult).then((r) => { setMovieCards((p) => [...p, ...r.results]); setMoviePage((p) => p + 1); }));
          if (showPage < showTotal) tasks.push(fetchList("shows-popular", showPage + 1, showAdult).then((r) => { setShowCards((p) => [...p, ...r.results]); setShowPage((p) => p + 1); }));
          await Promise.all(tasks);
          setPopularCount((c) => c + 20);
        } else if (which === "myServices" && providersKey && myServicesRegion) {
          const tasks = [];
          if (myServicesMoviePage < myServicesMovieTotal) {
            tasks.push(
              fetchMyServicesPage("movie", myServicesMoviePage + 1, showAdult, providersKey, myServicesRegion).then((r) => {
                setMyServicesMovieCards((p) => [...p, ...r.results]);
                setMyServicesMoviePage((p) => p + 1);
              }),
            );
          }
          if (myServicesShowPage < myServicesShowTotal) {
            tasks.push(
              fetchMyServicesPage("tv", myServicesShowPage + 1, showAdult, providersKey, myServicesRegion).then((r) => {
                setMyServicesShowCards((p) => [...p, ...r.results]);
                setMyServicesShowPage((p) => p + 1);
              }),
            );
          }
          await Promise.all(tasks);
          setMyServicesCount((c) => c + 20);
        }
      } catch {
        /* ignore */
      } finally {
        setBusy((b) => ({ ...b, [which]: false }));
      }
    },
    [
      busy,
      moviePage,
      showPage,
      movieTotal,
      showTotal,
      showAdult,
      myServicesMoviePage,
      myServicesShowPage,
      myServicesMovieTotal,
      myServicesShowTotal,
      providersKey,
      myServicesRegion,
    ],
  );

  // Write-through: persist so Back restores the page instead of refetching.
  useEffect(() => {
    if (isLoading) return;
    writeList(coreKey, {
      movieCards, showCards, comingSoon,
      moviePage, showPage, movieTotal, showTotal, popularCount,
      followedMovieIds, followedShowIds,
      myServicesMovieCards, myServicesShowCards,
      myServicesMoviePage, myServicesShowPage, myServicesMovieTotal, myServicesShowTotal, myServicesCount,
    });
  }, [
    coreKey, isLoading,
    movieCards, showCards, comingSoon,
    moviePage, showPage, movieTotal, showTotal, popularCount,
    followedMovieIds, followedShowIds,
    myServicesMovieCards, myServicesShowCards,
    myServicesMoviePage, myServicesShowPage, myServicesMovieTotal, myServicesShowTotal, myServicesCount,
  ]);

  useEffect(() => {
    if (!seedsLoaded || seedItems.length === 0) return;
    writeList(sugKey, {
      suggestedCards, suggestedOnServicesCards,
      suggestedPage, suggestedOnServicesPage,
      hasMoreSuggested, hasMoreSuggestedOnServices,
      shownSuggestedIds: [...shownSuggestedIdsRef.current],
    });
  }, [
    sugKey, seedsLoaded, seedItems,
    suggestedCards, suggestedOnServicesCards,
    suggestedPage, suggestedOnServicesPage,
    hasMoreSuggested, hasMoreSuggestedOnServices,
  ]);

  const today = new Date().toISOString().slice(0, 10);

  const movieItems = useMemo(
    () => movieCards.map((c) => ({ ...cardToItem(c, followedMovieIds), onFollowToggle: () => toggleFollow("movie", c.id) })),
    [movieCards, followedMovieIds, toggleFollow],
  );
  const showItems = useMemo(
    () => showCards.map((c) => ({ ...cardToItem(c, followedShowIds), onFollowToggle: () => toggleFollow("show", c.id) })),
    [showCards, followedShowIds, toggleFollow],
  );
  // movies-popular / shows-popular are TMDB's /trending/{movie,tv}/day feeds —
  // interleave them, preserving each feed's own trending order, rather than
  // re-sorting by tmdb_popularity (a slow-moving average that would undo the
  // trending order and make the row look static day to day).
  const popular = useMemo(() => {
    const merged = [];
    for (let i = 0; i < Math.max(movieItems.length, showItems.length); i += 1) {
      if (movieItems[i]) merged.push(movieItems[i]);
      if (showItems[i]) merged.push(showItems[i]);
    }
    return merged.slice(0, popularCount);
  }, [movieItems, showItems, popularCount]);

  const myServicesMovieItems = useMemo(
    () => myServicesMovieCards.map((c) => ({ ...cardToItem(c, followedMovieIds), onFollowToggle: () => toggleFollow("movie", c.id) })),
    [myServicesMovieCards, followedMovieIds, toggleFollow],
  );
  const myServicesShowItems = useMemo(
    () => myServicesShowCards.map((c) => ({ ...cardToItem(c, followedShowIds), onFollowToggle: () => toggleFollow("show", c.id) })),
    [myServicesShowCards, followedShowIds, toggleFollow],
  );
  const myServicesItems = useMemo(
    () =>
      [...myServicesMovieItems, ...myServicesShowItems]
        .sort((a, b) => b.tmdbPopularity - a.tmdbPopularity)
        .slice(0, myServicesCount),
    [myServicesMovieItems, myServicesShowItems, myServicesCount],
  );

  const toSuggestedItem = useCallback(
    (c) => ({
      ...cardToItem(c, c.type === "movie" ? followedMovieIds : followedShowIds),
      onFollowToggle: () => toggleFollow(c.type, c.id),
    }),
    [followedMovieIds, followedShowIds, toggleFollow],
  );
  const suggestedItems = useMemo(() => suggestedCards.map(toSuggestedItem), [suggestedCards, toSuggestedItem]);
  const suggestedOnServicesItems = useMemo(
    () => suggestedOnServicesCards.map(toSuggestedItem),
    [suggestedOnServicesCards, toSuggestedItem],
  );

  const comingSoonItems = useMemo(
    () =>
      comingSoon
        .map((c) => {
          const followed = c.type === "movie" ? followedMovieIds : followedShowIds;
          return {
            ...cardToItem(c, followed),
            releaseLabel:
              c.type === "movie"
                ? formatReleaseLabel(c.date)
                : c.date && c.date > today
                  ? formatReleaseLabel(c.date)
                  : "Airing",
            onFollowToggle: () => toggleFollow(c.type, c.id),
          };
        })
        .sort((a, b) => b.tmdbPopularity - a.tmdbPopularity),
    [comingSoon, followedMovieIds, followedShowIds, toggleFollow, today],
  );

  return {
    popular,
    comingSoonItems,
    movieItems,
    showItems,
    myServicesItems,
    suggestedItems,
    suggestedOnServicesItems,
    loadingSuggested,
    isLoading,
    error,
    followLimitError,
    clearFollowLimitError: () => setFollowLimitError(null),
    hasMoreMovies: moviePage < movieTotal,
    hasMoreShows: showPage < showTotal,
    hasMorePopular: popularCount < movieItems.length + showItems.length || moviePage < movieTotal || showPage < showTotal,
    hasMoreMyServices:
      myServicesCount < myServicesMovieItems.length + myServicesShowItems.length ||
      myServicesMoviePage < myServicesMovieTotal ||
      myServicesShowPage < myServicesShowTotal,
    hasMoreSuggested,
    hasMoreSuggestedOnServices,
    loadMoreMovies: () => loadMore("movies"),
    loadMoreShows: () => loadMore("shows"),
    loadMorePopular: () => loadMore("popular"),
    loadMoreMyServices: () => loadMore("myServices"),
    loadMoreSuggested,
    loadMoreSuggestedOnServices,
    loadingMoreMovies: busy.movies,
    loadingMoreShows: busy.shows,
    loadingMorePopular: busy.popular,
    loadingMoreMyServices: busy.myServices,
    loadingMoreSuggested,
    loadingMoreSuggestedOnServices,
  };
}
