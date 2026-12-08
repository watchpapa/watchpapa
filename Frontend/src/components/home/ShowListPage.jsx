import { useState } from "react";
import { Link } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../ui/PageHead.jsx";
import PageContainer from "../ui/PageContainer.jsx";
import PageHeader from "../ui/PageHeader.jsx";
import EmptyState from "../ui/EmptyState.jsx";
import ErrorNote from "../ui/ErrorNote.jsx";
import { Skeleton } from "../ui/Skeleton.jsx";
import CatchUpModal from "../watchlist/CatchUpModal.jsx";
import { LastAction, NextEpisodeRow } from "./NextEpisodeCard.jsx";
import { useContinueWatching } from "../../features/home/hooks/useContinueWatching.js";
import { usePreferences } from "../../features/preferences/PreferencesContext.jsx";
import { TvIcon } from "../icons/index.jsx";


function Shows({ cards, isLoading, hasFailed, busyShowId, markWatched, stopWatching, empty, onUpTo }) {
  if (hasFailed) return <ErrorNote>Your shows could not be read. Reload the page to try again.</ErrorNote>;
  if (isLoading) {
    return <div>{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="my-3 h-24" />)}</div>;
  }
  if (cards.length === 0) {
    return (
      <EmptyState
        icon={TvIcon}
        {...empty}
        action={<Link to="/shows" className="text-sm font-semibold text-white underline underline-offset-4">Browse shows</Link>}
      />
    );
  }
  return (
    <ul>
      {cards.map((card, index) => (
        <NextEpisodeRow key={card.showId} card={card} isBusy={busyShowId === card.showId} onWatched={markWatched} onStop={stopWatching} onUpTo={() => onUpTo(card, index)} />
      ))}
    </ul>
  );
}

// A page of shows you have started, each with its next episode. `view` says which
// shows, `empty` what to say when there are none.
function ShowListPage({ session, showAdult, view, path, title, subtitle, empty }) {
  const { localeKey } = usePreferences();
  const found = useContinueWatching(session, { showAdult, localeKey, view });
  // The card as it was when its dialog opened: it may leave the list while open.
  const [upTo, setUpTo] = useState(null);

  return (
    <AppLayout session={session}>
      <PageHead title={`${title} — watchpapa`} path={path} noindex />
      <PageContainer>
        <PageHeader title={title} subtitle={subtitle} ruled />
        <Shows {...found} empty={empty} onUpTo={(card, index) => setUpTo({ card, index })} />
        <div className="mt-4 text-sm text-text-muted" aria-live="polite">
          <LastAction action={found.lastAction} onUndo={found.undo} />
        </div>
      </PageContainer>
      {upTo && (
        <CatchUpModal
          show={upTo.card.show}
          progress={upTo.card.progress}
          session={session}
          title={upTo.card.show.name}
          from={{ seasonNumber: upTo.card.seasonNumber, episodeNumber: upTo.card.episode.episode_number }}
          isDatedAtFirst
          onChange={() => found.reread(upTo.card.showId, upTo.index)}
          onClose={() => setUpTo(null)}
        />
      )}
    </AppLayout>
  );
}

export default ShowListPage;
