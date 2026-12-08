import { Link } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import NextEpisodeCard, { LastAction } from "../../components/home/NextEpisodeCard.jsx";
import { WITH_NEW, useContinueWatching } from "../../features/home/hooks/useContinueWatching.js";
import { usePreferences } from "../../features/preferences/PreferencesContext.jsx";
import { TvIcon } from "../../components/icons/index.jsx";

const GRID = "grid grid-cols-1 gap-x-4 gap-y-8 xs:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

function Shows({ cards, isLoading, hasFailed, busyShowId, markWatched, stopWatching }) {
  if (hasFailed) return <ErrorNote>Your shows could not be read. Reload the page to try again.</ErrorNote>;
  if (isLoading) {
    return <div className={GRID}>{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="aspect-video" />)}</div>;
  }
  if (cards.length === 0) {
    return (
      <EmptyState
        icon={TvIcon}
        title="Nothing new right now"
        description="A show appears here when you have seen all there was of it and more comes out."
        action={<Link to="/shows" className="text-sm font-semibold text-white underline underline-offset-4">Browse shows</Link>}
      />
    );
  }
  return (
    <div className={GRID}>
      {cards.map((card) => (
        <NextEpisodeCard key={card.showId} card={card} isBusy={busyShowId === card.showId} onWatched={markWatched} onStop={stopWatching} />
      ))}
    </div>
  );
}

// Every show you were up to date on that has episodes you have not seen.
function NewEpisodesPage({ session, showAdult }) {
  const { localeKey } = usePreferences();
  const found = useContinueWatching(session, { showAdult, localeKey, view: WITH_NEW });

  return (
    <AppLayout session={session}>
      <PageHead title="New episodes — watchpapa" path="/new-episodes" noindex />
      <PageContainer>
        <PageHeader title="New episodes" subtitle="Shows you were up to date on that have more out since." ruled />
        <Shows {...found} />
        <div className="mt-4 text-sm text-text-muted" aria-live="polite">
          <LastAction action={found.lastAction} onUndo={found.undo} />
        </div>
      </PageContainer>
    </AppLayout>
  );
}

export default NewEpisodesPage;
