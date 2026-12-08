import { useState } from "react";
import { useNavigationType } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import HeroBanner from "../../components/home/HeroBanner.jsx";
import ContentHero from "../../components/home/ContentHero.jsx";
import SearchBar from "../../components/home/SearchBar.jsx";
import ComingSoonList from "../../components/home/ComingSoonList.jsx";
import { cn } from "../../lib/cn.js";
import MediaRow from "../../components/home/MediaRow.jsx";
import ContinueWatching from "../../components/home/ContinueWatching.jsx";
import { useContinueWatching } from "../../features/home/hooks/useContinueWatching.js";
import { useHomeData } from "../../features/home/hooks/useHomeData.js";
import { usePreferences } from "../../features/preferences/PreferencesContext.jsx";
import { HOME_ROW_LABELS, effectiveHomeRowOrder } from "../../lib/homeRows.js";
import UpgradePromptToast from "../../components/subscription/UpgradePromptToast.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import { organizationJsonLd, websiteJsonLd } from "../../lib/structuredData.js";
import PageContainer from "../../components/ui/PageContainer.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import { SkeletonPosterRow } from "../../components/ui/Skeleton.jsx";

function AppHomePage({ session, showAdult }) {
  const [search, setSearch] = useState("");
  const { homeRowOrder, homeHiddenRows, localeKey } = usePreferences();
  const d = useHomeData(session, showAdult);
  const continued = useContinueWatching(session, { showAdult, localeKey, isShown: !homeHiddenRows.includes("continueWatching") });
  // On Back the rows are restored from cache — don't replay the entrance animation.
  const isBack = useNavigationType() === "POP";

  const sectionsByKey = {
    // Not a poster row: drawn by its own component below.
    continueWatching: { items: continued.cards },
    popular: { items: d.popular, hasMore: d.hasMorePopular, onLoadMore: d.loadMorePopular, isLoadingMore: d.loadingMorePopular },
    suggested: { items: d.suggestedItems, hasMore: d.hasMoreSuggested, onLoadMore: d.loadMoreSuggested, isLoadingMore: d.loadingMoreSuggested },
    popularOnServices: { items: d.myServicesItems, hasMore: d.hasMoreMyServices, onLoadMore: d.loadMoreMyServices, isLoadingMore: d.loadingMoreMyServices },
    suggestedOnServices: { items: d.suggestedOnServicesItems, hasMore: d.hasMoreSuggestedOnServices, onLoadMore: d.loadMoreSuggestedOnServices, isLoadingMore: d.loadingMoreSuggestedOnServices },
    comingSoon: { items: d.comingSoonItems, hasMore: false, onLoadMore: null, isLoadingMore: false },
    movies: { items: d.movieItems, hasMore: d.hasMoreMovies, onLoadMore: d.loadMoreMovies, isLoadingMore: d.loadingMoreMovies },
    shows: { items: d.showItems, hasMore: d.hasMoreShows, onLoadMore: d.loadMoreShows, isLoadingMore: d.loadingMoreShows },
  };

  const sections = effectiveHomeRowOrder(homeRowOrder)
    .filter((key) => !homeHiddenRows.includes(key))
    .map((key) => ({ key, title: HOME_ROW_LABELS[key], ...sectionsByKey[key] }));
  const comingSoon = sections.find((s) => s.key === "comingSoon" && s.items.length > 0);

  return (
    <AppLayout session={session}>
      <PageHead
        title="Discover Films, Shows & People"
        description="Browse popular movies and TV shows, explore people and cast, check upcoming releases, and track what to watch next."
        path="/"
        jsonLd={[organizationJsonLd(), websiteJsonLd()]}
      />
      {d.followLimitError && <UpgradePromptToast message={d.followLimitError} onDismiss={d.clearFollowLimitError} session={session} />}
      <PageContainer width="wide" className="space-y-12">
        {!session && (
          <p className="max-w-[80ch] text-sm text-text-muted">
            Welcome to watchpapa, your home for films and shows: rate what you&rsquo;ve watched, build watchlists,
            follow the titles and people you love, and never miss a release.
          </p>
        )}
        {/* Wide screens have the search field in the header. */}
        <div className="xl:hidden">
          <SearchBar value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {!d.isLoading && d.popular.length > 0 ? (
          <ContentHero
            items={d.popular}
            isAuthenticated={!!session}
            aside={comingSoon && (
              <ComingSoonList title={comingSoon.title} items={comingSoon.items} isAuthenticated={!!session} />
            )}
          />
        ) : (
          <HeroBanner />
        )}
        {d.error && <ErrorNote>Failed to load content: {d.error}</ErrorNote>}
        {d.isLoading ? (
          <><SkeletonPosterRow /><SkeletonPosterRow /><SkeletonPosterRow /></>
        ) : (
          sections
            // Continue watching stays to offer the undo of its last card.
            .filter(({ key, items }) => items.length > 0 || (key === "continueWatching" && continued.lastAction))
            .map(({ key, title, items, hasMore, onLoadMore, isLoadingMore }, index) => (
              <div
                key={key}
                // On wide screens "Coming soon" is the list beside the lead.
                className={cn(!isBack && "animate-slide-up", key === "comingSoon" && "lg:hidden")}
                style={isBack ? undefined : { animationDelay: `${index * 0.06}s`, animationFillMode: "both" }}
              >
                {key === "continueWatching" ? (
                  <ContinueWatching title={title} {...continued} />
                ) : (
                  <MediaRow rowKey={key} title={title} items={items} session={session} hasMore={hasMore} onLoadMore={onLoadMore} isLoadingMore={isLoadingMore} />
                )}
              </div>
            ))
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default AppHomePage;
