import { useRef } from "react";
import { Link } from "react-router-dom";
import Button from "../ui/Button.jsx";
import SectionTitle from "../ui/SectionTitle.jsx";
import ScrollStrip from "../ui/ScrollStrip.jsx";
import PosterThumb from "./PosterThumb.jsx";
import { ProgressBar } from "../watchlist/WatchProgress.jsx";
import { useRowScrollRestore } from "../../hooks/index.js";

const SLOT_CLASS = "flex w-60 shrink-0 snap-start flex-col sm:w-68 lg:w-75";
// Middle of the 16:9 still at the lg width above, below the strip's top padding.
const ARROW_TOP_CLASS = "top-[calc(0.5rem+84px)]";

const code = ({ seasonNumber, episode }) => `S${seasonNumber} E${episode.episode_number}`;

function Card({ card, isBusy, onWatched, onStop }) {
  const { showId, show, episode, seasonNumber, watched, total, left, isNew } = card;
  const showPath = `/shows/${showId}`;
  const episodePath = `${showPath}/seasons/${seasonNumber}/episodes/${episode.episode_number}`;
  return (
    <article className={SLOT_CLASS}>
      <Link to={episodePath} tabIndex={-1} aria-hidden>
        <PosterThumb posterPath={episode.poster_path ?? show.backdrop_path} nsfw={show.nsfw} size="w300" className="aspect-video w-full" />
      </Link>
      <p className="mt-2 flex items-baseline gap-2">
        <Link to={showPath} className="truncate font-bold text-white hover:underline">{show.name}</Link>
        {isNew && <span className="shrink-0 text-xs font-bold text-white">New</span>}
      </p>
      <Link to={episodePath} className="block truncate text-sm text-text-muted hover:text-white">
        <span className="mr-2 tabular-nums">{code(card)}</span>
        {episode.name}
      </Link>
      <ProgressBar watched={watched} total={total} label={`Episodes of ${show.name} watched`} className="mt-2 h-1" />
      <p className="mt-1 flex items-center justify-between gap-x-3 text-xs text-text-faint">
        <span>{left} {left === 1 ? "episode" : "episodes"} left</span>
        <button type="button" onClick={() => onStop(card)} disabled={isBusy} className="min-h-8 underline hover:text-white">
          Stopped watching
        </button>
      </p>
      <Button variant="secondary" size="sm" className="mt-1 w-full" loading={isBusy} onClick={() => onWatched(card)} aria-label={`Watched ${show.name} ${code(card)}`}>
        Watched
      </Button>
    </article>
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
  const scrollRef = useRef(null);
  useRowScrollRestore(scrollRef, "continueWatching", cards.length > 0);
  if (cards.length === 0 && !lastAction) return null;

  return (
    <section className="group/row">
      <SectionTitle size="lg">{title}</SectionTitle>
      <ScrollStrip scrollRef={scrollRef} itemCount={cards.length} arrowTopClass={ARROW_TOP_CLASS}>
        {cards.map((card) => (
          <Card key={card.showId} card={card} isBusy={busyShowId === card.showId} onWatched={markWatched} onStop={stopWatching} />
        ))}
      </ScrollStrip>
      <div className="text-sm text-text-muted" aria-live="polite">
        <LastAction action={lastAction} onUndo={undo} />
      </div>
    </section>
  );
}

export default ContinueWatching;
