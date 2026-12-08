import AppLayout from "../../layouts/AppLayout.jsx";
import Input from "../../components/ui/Input.jsx";
import CollectionCard from "../../components/detail/CollectionCard.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import SectionTitle from "../../components/ui/SectionTitle.jsx";
import PosterGrid from "../../components/home/PosterGrid.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import LoadMoreButton from "../../components/ui/LoadMoreButton.jsx";
import { SkeletonPosterGrid } from "../../components/ui/Skeleton.jsx";
import { useCollectionSearch } from "../../features/collection/hooks/useCollectionSearch.js";
import { useSearchParamState } from "../../hooks/index.js";
import { SearchIcon } from "../../components/icons/index.jsx";

// TMDB cannot list all collections, so an empty page offers some to start from.
// These are only search words; what they find is read live.
const WELL_KNOWN = [
  "Alien", "Back to the Future", "Harry Potter", "Indiana Jones",
  "James Bond", "John Wick", "Jurassic Park", "Mad Max",
  "Mission: Impossible", "Shrek", "Star Wars", "The Lord of the Rings",
];

function WellKnown({ onPick }) {
  return (
    <section>
      <SectionTitle size="lg">Start with a well-known one</SectionTitle>
      <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
        {WELL_KNOWN.map((name) => (
          <li key={name} className="border-b border-border">
            <button
              type="button"
              onClick={() => onPick(name)}
              className="w-full py-4 text-left text-xl font-extrabold tracking-tight text-white underline-offset-4 hover:underline sm:text-2xl"
            >
              {name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CollectionsPage({ session }) {
  // Kept in the address, so Back from a collection returns to the results.
  const [query, setQuery] = useSearchParamState("q", "");
  const { results, isLoading, isLoadingMore, error, hasMore, loadMore } = useCollectionSearch(query);
  const trimmed = query.trim();

  return (
    <AppLayout session={session}>
      <PageHead title="Collections" description="Search movie franchises and collections on watchpapa." path="/collections" />
      <PageContainer width="wide" className="space-y-8">
        <PageHeader title="Collections" size="lg" subtitle="Every film in a franchise, in release order." className="border-b-2 border-ink pb-4">
          <div className="relative max-w-2xl">
            <SearchIcon size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-faint" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search collections…" className="pl-11" aria-label="Search collections" />
          </div>
        </PageHeader>

        {error && <ErrorNote>{error}</ErrorNote>}

        {trimmed.length < 2 ? (
          <WellKnown onPick={setQuery} />
        ) : isLoading ? (
          <SkeletonPosterGrid count={14} />
        ) : results.length === 0 ? (
          <EmptyState title={`No collections found for “${trimmed}”`} />
        ) : (
          <>
            <PosterGrid>
              {results.map((r) => <CollectionCard key={r.id} id={r.id} name={r.name} posterPath={r.poster_path} />)}
            </PosterGrid>
            <LoadMoreButton onClick={loadMore} loading={isLoadingMore} hasMore={hasMore} />
          </>
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default CollectionsPage;
