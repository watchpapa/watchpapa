import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSearchParamState } from "../../hooks/index.js";
import AppLayout from "../../layouts/AppLayout.jsx";
import MediaCard from "../../components/home/MediaCard.jsx";
import PosterGrid from "../../components/home/PosterGrid.jsx";
import SearchBar from "../../components/home/SearchBar.jsx";
import { useSearch } from "../../features/search/hooks/useSearch.js";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import PillTabs from "../../components/ui/PillTabs.jsx";
import Select from "../../components/ui/Select.jsx";
import SectionTitle from "../../components/ui/SectionTitle.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import Button from "../../components/ui/Button.jsx";
import LoadMoreButton from "../../components/ui/LoadMoreButton.jsx";
import { SkeletonPosterGrid } from "../../components/ui/Skeleton.jsx";
import PersonRows from "../../components/people/PersonRows.jsx";
import PopularRows from "../../components/home/PopularRows.jsx";
import PosterThumb from "../../components/home/PosterThumb.jsx";
import CollectionCard from "../../components/detail/CollectionCard.jsx";
import { useCollectionSearch } from "../../features/collection/hooks/useCollectionSearch.js";
import { LayersIcon } from "../../components/icons/index.jsx";
import { cn } from "../../lib/cn.js";
import { followBlock } from "../../lib/followGate.js";

const TYPE_TABS = [
  { key: "all", label: "All" },
  { key: "movie", label: "Movies" },
  { key: "show", label: "Shows" },
  { key: "person", label: "People" },
  { key: "collection", label: "Collections" },
];

// Under "All", only the first few sit above the posters; the tab has the rest.
// Phones stack them, so they show fewer.
const COLLECTIONS_PREVIEW = 4;
const COLLECTIONS_PREVIEW_PHONE = 2;

const SORTS = [
  { key: "relevance", label: "Most relevant" },
  { key: "popularity", label: "Popularity" },
  { key: "rating", label: "Highest rated" },
  { key: "newest", label: "Newest" },
  { key: "title", label: "Title A-Z" },
];

function sortResults(results, sort) {
  if (sort === "relevance") return results;
  const arr = [...results];
  if (sort === "popularity") arr.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
  else if (sort === "rating") arr.sort((a, b) => (b.voteAverage ?? 0) - (a.voteAverage ?? 0));
  else if (sort === "newest") {
    arr.sort((a, b) => {
      if (!a.date && !b.date) return 0;
      if (!a.date) return 1;
      if (!b.date) return -1;
      return b.date.localeCompare(a.date);
    });
  } else if (sort === "title") arr.sort((a, b) => a.title.localeCompare(b.title));
  return arr;
}

function CollectionRows({ collections }) {
  return (
    <ul className="grid grid-cols-1 gap-x-8 border-t-2 border-ink sm:grid-cols-2 xl:grid-cols-4">
      {collections.map((collection, index) => (
        <li key={collection.id} className={cn("min-w-0 border-b border-border", index >= COLLECTIONS_PREVIEW_PHONE && "max-sm:hidden")}>
          <Link to={`/collections/${collection.id}`} className="group flex items-center gap-3 py-2 transition-colors hover:bg-surface-2">
            <PosterThumb posterPath={collection.poster_path} className="h-16 w-11" fallback={<LayersIcon size={16} />} />
            <span className="min-w-0 break-words font-bold leading-tight text-white underline-offset-4 group-hover:underline">{collection.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// The year already says a film is out; "Ended" or "Canceled" says more.
function statusBesideYear(item) {
  const status = followBlock(item.type, item);
  return status === "Released" && item.year ? null : status;
}

function SearchPage({ session, showAdult }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const qFromUrl = searchParams.get("q") ?? "";
  const q = qFromUrl.trim();
  const [barValue, setBarValue] = useState(qFromUrl);

  // Keep the bar in sync with the URL query (state adjusted during render — no
  // effects). Type filter + sort are URL-backed so Back restores them; they now
  // persist across query edits rather than resetting to defaults.
  const [seenUrlQ, setSeenUrlQ] = useState(qFromUrl);
  if (seenUrlQ !== qFromUrl) {
    setSeenUrlQ(qFromUrl);
    setBarValue(qFromUrl);
  }
  const [typeFilter, setTypeFilter] = useSearchParamState("type", "all");
  const [sort, setSort] = useSearchParamState("sort", "relevance");

  const { results, isLoading, isLoadingMore, status, hasMore, loadMore } = useSearch(q, { showAdult, cache: true });

  const collectionSearch = useCollectionSearch(q);
  // The last query's collections stay in the hook while the next one loads.
  const collections = collectionSearch.isLoading ? [] : collectionSearch.results;

  const counts = useMemo(
    () => ({
      all: results.length + collections.length,
      movie: results.filter((r) => r.type === "movie").length,
      show: results.filter((r) => r.type === "show").length,
      person: results.filter((r) => r.type === "person").length,
      collection: collections.length,
    }),
    [results, collections.length],
  );

  // Movies + shows share one sorted grid; people get their own section (a
  // person card and a poster card don't mix, and rating/date sorts mean
  // nothing for a person).
  const { mediaVisible, peopleVisible } = useMemo(() => {
    const filtered = typeFilter === "all" ? results : results.filter((r) => r.type === typeFilter);
    return {
      mediaVisible: sortResults(filtered.filter((r) => r.type !== "person"), sort),
      peopleVisible: filtered.filter((r) => r.type === "person"),
    };
  }, [results, typeFilter, sort]);

  const hasResults = results.length > 0 || collections.length > 0;
  const showEmpty = status !== "loading" && status !== "idle" && !collectionSearch.isLoading && !hasResults;
  const isCollectionsTab = typeFilter === "collection";
  const isSortable = !isCollectionsTab && typeFilter !== "person";

  function handleSearchChange(e) {
    const v = e.target.value;
    setBarValue(v);
    const next = new URLSearchParams(searchParams);
    if (v) next.set("q", v);
    else next.delete("q");
    setSearchParams(next, { replace: true });
  }

  return (
    <AppLayout session={session}>
      <PageHead
        title={q ? `"${q}"` : "Search"}
        description={q ? `Search results for "${q}" on watchpapa: films, shows, people and collections.` : "Search films, shows, and people on watchpapa."}
        path={q ? `/search?q=${encodeURIComponent(q)}` : "/search"}
        noindex={!!q}
      />
      <PageContainer width="wide" className="space-y-6">
        <PageHeader title={q ? <>Results for &ldquo;{q}&rdquo;</> : "Search"} size="lg" className="border-b-2 border-ink pb-4">
          {/* Typeahead dropdown suppressed: the full grid is right below. */}
          <SearchBar value={barValue} onChange={handleSearchChange} showDropdown={false} maxWidthClass="max-w-2xl" autoFocus={!q} />
        </PageHeader>

        {hasResults && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <PillTabs
              aria-label="Result type"
              tabs={TYPE_TABS.filter((t) => t.key === "all" || counts[t.key] > 0).map((t) => ({ value: t.key, label: t.label, count: counts[t.key] }))}
              value={typeFilter}
              onChange={setTypeFilter}
              className="w-fit max-w-full"
            />
            {isSortable && (
              <label className="flex items-center gap-2 text-sm text-text-muted sm:shrink-0">
                <span className="shrink-0">Sort by</span>
                <Select value={sort} onChange={setSort} options={SORTS.map((s) => ({ value: s.key, label: s.label }))} className="min-w-0 flex-1 sm:w-48 sm:flex-none" />
              </label>
            )}
          </div>
        )}

        {isLoading && !hasResults && <SkeletonPosterGrid />}

        {!q && !isLoading && <PopularRows session={session} showAdult={showAdult} />}

        {showEmpty && q && (
          <EmptyState title={<>No results for &ldquo;{q}&rdquo;</>} description="Check the spelling or try a shorter query." />
        )}

        {hasResults && (
          <>
            {typeFilter === "all" && collections.length > 0 && (
              <section className="space-y-3">
                <SectionTitle
                  size="lg"
                  action={collections.length > COLLECTIONS_PREVIEW_PHONE && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className={cn(collections.length <= COLLECTIONS_PREVIEW && "sm:hidden")}
                      onClick={() => setTypeFilter("collection")}
                    >
                      All collections
                    </Button>
                  )}
                >
                  Collections
                </SectionTitle>
                <CollectionRows collections={collections.slice(0, COLLECTIONS_PREVIEW)} />
              </section>
            )}

            {isCollectionsTab && (
              <>
                <PosterGrid>
                  {collections.map((c) => <CollectionCard key={c.id} id={c.id} name={c.name} posterPath={c.poster_path} />)}
                </PosterGrid>
                <LoadMoreButton onClick={collectionSearch.loadMore} loading={collectionSearch.isLoadingMore} hasMore={collectionSearch.hasMore} label="Load more collections" />
              </>
            )}

            {mediaVisible.length > 0 && (
              <section className="space-y-3">
                {typeFilter === "all" && (peopleVisible.length > 0 || collections.length > 0) && <SectionTitle size="lg">Movies and shows</SectionTitle>}
                <PosterGrid>
                  {mediaVisible.map((item) => (
                    <MediaCard
                      key={`${item.type}-${item.tmdbId}`}
                      id={item.tmdbId}
                      type={item.type}
                      title={item.title}
                      posterPath={item.posterPath}
                      isAuthenticated={!!session}
                      nsfw={item.nsfw}
                      year={item.year}
                      followBlockedLabel={statusBesideYear(item)}
                      hideType={typeFilter !== "all"}
                    />
                  ))}
                </PosterGrid>
              </section>
            )}

            {peopleVisible.length > 0 && (
              <section className="space-y-3">
                {typeFilter === "all" && <SectionTitle size="lg">People</SectionTitle>}
                <PersonRows people={peopleVisible.map((item) => ({ id: item.tmdbId, name: item.title, photoPath: item.posterPath }))} />
              </section>
            )}

            {!isCollectionsTab && mediaVisible.length === 0 && peopleVisible.length === 0 && !(typeFilter === "all" && collections.length > 0) && (
              <EmptyState compact title="Nothing in this category" description="Try another filter or load more results." />
            )}

            <LoadMoreButton onClick={loadMore} loading={isLoadingMore} hasMore={!isCollectionsTab && hasMore} label="Load more results" />
          </>
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default SearchPage;
