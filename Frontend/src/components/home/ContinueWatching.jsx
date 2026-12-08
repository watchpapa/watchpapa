import { useState } from "react";
import { Link } from "react-router-dom";
import Button from "../ui/Button.jsx";
import SectionTitle from "../ui/SectionTitle.jsx";
import PosterThumb from "./PosterThumb.jsx";
import { ProgressBar } from "../watchlist/WatchProgress.jsx";

const SHOWN_AT_FIRST = 4;

const code = ({ seasonNumber, episode }) => `S${seasonNumber} E${episode.episode_number}`;

function Row({ card, isBusy, onWatched, onStop }) {
  const { showId, show, episode, seasonNumber, watched, total, left, isNew } = card;
  const showPath = `/shows/${showId}`;
  const episodePath = `${showPath}/seasons/${seasonNumber}/episodes/${episode.episode_number}`;
  return (
    <li className="flex gap-3 border-b border-border py-3">
      <Link to={episodePath} className="shrink-0 self-start" tabIndex={-1} aria-hidden>
        <PosterThumb posterPath={episode.poster_path ?? show.backdrop_path} nsfw={show.nsfw} size="w300" className="aspect-video w-24 sm:w-36" />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2">
          <Link to={showPath} className="truncate font-bold text-white hover:underline">{show.name}</Link>
          {isNew && <span className="shrink-0 text-xs font-bold text-white">New</span>}
        </p>
        <Link to={episodePath} className="block truncate text-sm text-text-muted hover:text-white">
          <span className="mr-2 tabular-nums">{code(card)}</span>
          {episode.name}
        </Link>
        <ProgressBar watched={watched} total={total} label={`Episodes of ${show.name} watched`} className="mt-2 h-1" />
        <p className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-xs text-text-faint">
          <span>{left} {left === 1 ? "episode" : "episodes"} left</span>
          <button type="button" onClick={() => onStop(card)} disabled={isBusy} className="min-h-8 underline hover:text-white">
            Stopped watching
          </button>
        </p>
      </div>
      <Button variant="secondary" size="sm" className="self-center" loading={isBusy} onClick={() => onWatched(card)} aria-label={`Watched ${show.name} ${code(card)}`}>
        Watched
      </Button>
    </li>
  );
}

function LastAction({ action, onUndo }) {
  if (!action) return null;
  if (action.failed) return <p className="text-red-300">That did not save. Try again.</p>;
  const { card, isStop } = action;
  return (
    <p>
      {isStop ? `Stopped watching ${card.show.name}. Logging an episode brings it back.` : `Logged ${card.show.name} ${code(card)}.`}{" "}
      <button type="button" onClick={onUndo} className="min-h-8 font-semibold text-white underline">Undo</button>
    </p>
  );
}

// The shows you are part way through, each with its next episode.
function ContinueWatching({ title, cards, busyShowId, lastAction, markWatched, stopWatching, undo }) {
  const [showsAll, setShowsAll] = useState(false);
  if (cards.length === 0 && !lastAction) return null;

  return (
    <section>
      <SectionTitle size="lg">{title}</SectionTitle>
      <ul className="grid grid-cols-1 border-t-2 border-ink lg:grid-cols-2 lg:gap-x-8">
        {(showsAll ? cards : cards.slice(0, SHOWN_AT_FIRST)).map((card) => (
          <Row key={card.showId} card={card} isBusy={busyShowId === card.showId} onWatched={markWatched} onStop={stopWatching} />
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-sm text-text-muted">
        <div aria-live="polite"><LastAction action={lastAction} onUndo={undo} /></div>
        {cards.length > SHOWN_AT_FIRST && (
          <Button variant="ghost" size="xs" onClick={() => setShowsAll((all) => !all)}>
            {showsAll ? "Show fewer" : `Show all ${cards.length}`}
          </Button>
        )}
      </div>
    </section>
  );
}

export default ContinueWatching;
