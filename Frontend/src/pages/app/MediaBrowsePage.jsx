import { useState } from "react";
import AppLayout from "../../layouts/AppLayout.jsx";
import MediaRow from "../../components/home/MediaRow.jsx";
import SearchBar from "../../components/home/SearchBar.jsx";
import ContentHero from "../../components/home/ContentHero.jsx";
import ComingSoonList from "../../components/home/ComingSoonList.jsx";
import UpgradePromptToast from "../../components/subscription/UpgradePromptToast.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import { Skeleton, SkeletonPosterRow } from "../../components/ui/Skeleton.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import { useMediaBrowse } from "../../features/content/hooks/useMediaBrowse.js";

const COPY = {
  movie: {
    title: "Movies",
    path: "/movies",
    description: "Browse popular and upcoming movies by genre on watchpapa.",
  },
  show: {
    title: "Shows",
    path: "/shows",
    description: "Browse popular and upcoming TV shows by genre on watchpapa.",
  },
};

const genreAnchor = (genreId) => `genre-${genreId}`;

// The page is long: its genres are listed at the top, like a table of contents.
function GenreIndex({ genres }) {
  return (
    // The height is held while the genre rows load, so nothing below jumps.
    <nav aria-label="Genres" className="scrollbar-none flex min-h-9 gap-5 overflow-x-auto">
      {genres.map(({ genreId, genreName }) => (
        <button
          key={genreId}
          type="button"
          onClick={() => document.getElementById(genreAnchor(genreId))?.scrollIntoView()}
          className="shrink-0 py-1.5 text-sm font-semibold text-text-muted underline-offset-4 hover:text-white hover:underline"
        >
          {genreName}
        </button>
      ))}
    </nav>
  );
}

// /movies and /shows were two 95%-identical files; this is the one page,
// parameterised by `kind`.
function MediaBrowsePage({ kind, session, showAdult }) {
  const copy = COPY[kind];
  const [search, setSearch] = useState("");
  const {
    popular, comingSoonItems, byGenre, myServicesItems, hasMoreMyServices, loadMoreMyServices, loadingMyServices,
    isLoading, error, followLimitError, clearFollowLimitError, hasMorePopular, loadMorePopular, loadingMorePopular,
  } = useMediaBrowse(kind, session, showAdult);

  return (
    <AppLayout session={session}>
      <PageHead title={copy.title} description={copy.description} path={copy.path} />
      {followLimitError && <UpgradePromptToast message={followLimitError} onDismiss={clearFollowLimitError} session={session} />}
      <PageContainer width="wide" className="space-y-10">
        <PageHeader title={copy.title} size="lg" className="border-b-2 border-ink pb-2">
          {/* Wide screens have the search field in the header. */}
          <div className="xl:hidden">
            <SearchBar value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <GenreIndex genres={byGenre} />
        </PageHeader>

        {error && <ErrorNote>Failed to load {copy.title.toLowerCase()}: {error}</ErrorNote>}

        {isLoading ? (
          <>
            {/* The height of the lead, so the rows below do not jump. */}
            <Skeleton className="h-80 rounded-md sm:h-96 lg:h-[460px] 3xl:h-[540px]" />
            <SkeletonPosterRow />
            <SkeletonPosterRow />
          </>
        ) : (
          <>
            <ContentHero
              items={popular}
              isAuthenticated={!!session}
              headingAs="h2"
              aside={comingSoonItems.length > 0 && (
                <ComingSoonList title="Coming soon" items={comingSoonItems} isAuthenticated={!!session} />
              )}
            />
            <MediaRow rowKey="popular" title="Popular" items={popular} session={session} hasMore={hasMorePopular} onLoadMore={loadMorePopular} isLoadingMore={loadingMorePopular} />
            {comingSoonItems.length > 0 && (
              // On wide screens "Coming soon" is the list beside the lead.
              <div className="lg:hidden">
                <MediaRow rowKey="coming-soon" title="Coming soon" items={comingSoonItems} session={session} />
              </div>
            )}
            {myServicesItems.length > 0 && (
              <MediaRow rowKey="my-services" title="Available on your services" items={myServicesItems} session={session} hasMore={hasMoreMyServices} onLoadMore={loadMoreMyServices} isLoadingMore={loadingMyServices} />
            )}
            {byGenre.map(({ genreId, genreName, items, hasMore, onLoadMore, isLoadingMore }) => (
              // Clears the sticky header when jumped to.
              <div key={genreId} id={genreAnchor(genreId)} className="scroll-mt-20">
                <MediaRow rowKey={genreAnchor(genreId)} title={genreName} items={items} session={session} hasMore={hasMore} onLoadMore={onLoadMore} isLoadingMore={isLoadingMore} />
              </div>
            ))}
          </>
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default MediaBrowsePage;
