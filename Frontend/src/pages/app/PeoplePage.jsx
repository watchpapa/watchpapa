import { useState } from "react";
import { Link } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import SearchBar from "../../components/home/SearchBar.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import LoadMoreButton from "../../components/ui/LoadMoreButton.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import { usePeoplePageData } from "../../features/people/hooks/usePeoplePageData.js";
import { tmdbImg } from "../../lib/tmdbImage.js";
import { UserIcon } from "../../components/icons/index.jsx";

// Four portraits lead the chart: one row on wide screens, two on phones. TMDB
// sends 20 people a page, so the rows below also fill their columns evenly.
const LEAD_COUNT = 4;
const LEAD_GRID = "grid grid-cols-2 gap-x-3 gap-y-5 sm:gap-x-6 lg:grid-cols-4";
const CHART_GRID = "grid grid-cols-1 gap-x-8 border-t-2 border-ink sm:grid-cols-2 xl:grid-cols-4";

// Nearly everyone on the chart acts, so only other work is worth naming.
const otherWork = (person) => (person.known_for_department === "Acting" ? null : person.known_for_department);

function Portrait({ person, size, iconSize, className, loading = "lazy" }) {
  return (
    <span className={`flex items-center justify-center overflow-hidden bg-surface-3 text-text-faint ${className}`}>
      {person.profile_path ? (
        <img src={tmdbImg(person.profile_path, size)} alt="" className="h-full w-full object-cover object-top transition-opacity group-hover:opacity-80" loading={loading} />
      ) : (
        <UserIcon size={iconSize} />
      )}
    </span>
  );
}

function LeadPerson({ person, rank }) {
  return (
    <li className="min-w-0">
      <Link to={`/people/${person.id}`} className="group block">
        <Portrait person={person} size="h632" loading="eager" iconSize={48} className="aspect-[4/5] w-full rounded-md" />
        <span className="mt-2 flex items-baseline gap-3">
          <span className="text-2xl font-black tabular-nums text-text-muted sm:text-4xl">{rank}</span>
          <span className="min-w-0">
            <span className="block break-words text-base font-extrabold leading-tight text-white underline-offset-4 group-hover:underline sm:text-xl">{person.name}</span>
            {otherWork(person) && <span className="block text-xs text-text-muted">{otherWork(person)}</span>}
          </span>
        </span>
      </Link>
    </li>
  );
}

function ChartRow({ person, rank }) {
  return (
    <li className="min-w-0 border-b border-border">
      <Link to={`/people/${person.id}`} className="group flex items-center gap-3 py-2 transition-colors hover:bg-surface-2">
        <span className="w-9 shrink-0 text-lg font-black tabular-nums text-text-muted">{rank}</span>
        <Portrait person={person} size="w185" iconSize={18} className="h-16 w-12 shrink-0 rounded-sm" />
        <span className="min-w-0">
          <span className="block break-words font-bold leading-tight text-white underline-offset-4 group-hover:underline">{person.name}</span>
          {otherWork(person) && <span className="block text-xs text-text-muted">{otherWork(person)}</span>}
        </span>
      </Link>
    </li>
  );
}

function SkeletonChart() {
  return (
    <div className={LEAD_GRID} aria-hidden>
      {Array.from({ length: LEAD_COUNT }).map((_, i) => (
        <Skeleton key={i} className="aspect-[4/5] rounded-md" />
      ))}
    </div>
  );
}

function PeoplePage({ session, showAdult }) {
  const [search, setSearch] = useState("");
  const { people, isLoading, isLoadingMore, hasMore, loadMore, error } = usePeoplePageData(showAdult);
  const rest = people.slice(LEAD_COUNT);

  return (
    <AppLayout session={session}>
      <PageHead title="People" description="Browse popular actors, directors and crew on watchpapa." path="/people" />
      <PageContainer width="wide" className="space-y-8">
        <PageHeader title="Popular people" size="lg" className="border-b-2 border-ink pb-2">
          {/* Wide screens have the search field in the header. */}
          <div className="xl:hidden">
            <SearchBar value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </PageHeader>

        {error && <ErrorNote>Failed to load people: {error}</ErrorNote>}

        {isLoading ? (
          <SkeletonChart />
        ) : (
          <>
            <ol className={LEAD_GRID}>
              {people.slice(0, LEAD_COUNT).map((person, i) => <LeadPerson key={person.id} person={person} rank={i + 1} />)}
            </ol>
            {rest.length > 0 && (
              <ol start={LEAD_COUNT + 1} className={CHART_GRID}>
                {rest.map((person, i) => <ChartRow key={person.id} person={person} rank={LEAD_COUNT + i + 1} />)}
              </ol>
            )}
          </>
        )}

        {!isLoading && <LoadMoreButton onClick={loadMore} loading={isLoadingMore} hasMore={hasMore} />}
      </PageContainer>
    </AppLayout>
  );
}

export default PeoplePage;
