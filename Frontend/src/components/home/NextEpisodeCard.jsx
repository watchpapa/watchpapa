import { Link } from "react-router-dom";
import Button from "../ui/Button.jsx";
import { useConfirm } from "../../hooks/useConfirm.jsx";
import PosterThumb from "./PosterThumb.jsx";
import { ProgressBar } from "../watchlist/WatchProgress.jsx";
import { cn } from "../../lib/cn.js";

const code = ({ seasonNumber, episode }) => `S${seasonNumber} E${episode.episode_number}`;

const episodes = (count, kind) => `${count} ${kind}${count === 1 ? "episode" : "episodes"}`;

// What the card says is waiting: the new ones once you had been up to date.
const waiting = ({ newCount, left }) => (newCount > 0 ? episodes(newCount, "new ") : `${episodes(left, "")} left`);

// The list pages say how far you are instead.
const progressSoFar = ({ watched, total, newCount }) => `${watched} of ${total} watched${newCount > 0 ? `, ${newCount} new` : ""}`;

const episodePath = ({ showId, seasonNumber, episode }) => `/shows/${showId}/seasons/${seasonNumber}/episodes/${episode.episode_number}`;

function Still({ card, className }) {
  const { show, episode } = card;
  return (
    <Link to={episodePath(card)} className="shrink-0 self-start" tabIndex={-1} aria-hidden>
      <PosterThumb posterPath={episode.poster_path ?? show.backdrop_path} nsfw={show.nsfw} size="w300" className={cn("aspect-video", className)} />
    </Link>
  );
}

// It sits close to the other buttons, so a stray tap must not give a show up.
function StopButton({ card, isBusy, onStop }) {
  const [ask, dialog] = useConfirm();
  const stop = async () => {
    const message = `${card.show.name} leaves your list and its notifications stop. Logging an episode of it brings it back.`;
    if (await ask({ title: "Stop watching?", message, confirmLabel: "Stop watching", cancelLabel: "Keep watching" })) onStop(card);
  };
  return (
    <>
      <button type="button" onClick={stop} disabled={isBusy} className="min-h-8 underline hover:text-white">
        Stopped watching
      </button>
      {dialog}
    </>
  );
}

// The show, its next episode, the progress bar and, under it, `summary` beside the
// way to give the show up.
function Facts({ card, summary, isBusy, onStop }) {
  const { showId, show, episode, watched, total, isNew } = card;
  return (
    <>
      <p className="flex items-baseline gap-2">
        <Link to={`/shows/${showId}`} className="truncate font-bold text-white hover:underline">{show.name}</Link>
        {isNew && <span className="shrink-0 text-xs font-bold text-white">New</span>}
      </p>
      <Link to={episodePath(card)} className="block truncate text-sm text-text-muted hover:text-white">
        <span className="mr-2 tabular-nums">{code(card)}</span>
        {episode.name}
      </Link>
      <ProgressBar watched={watched} total={total} label={`Episodes of ${show.name} watched`} className="mt-2 h-1" />
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-xs text-text-faint">
        <span className="tabular-nums">{summary}</span>
        <StopButton card={card} isBusy={isBusy} onStop={onStop} />
      </div>
    </>
  );
}

function WatchedButton({ card, isBusy, onWatched, className }) {
  return (
    <Button variant="secondary" size="sm" className={className} loading={isBusy} onClick={() => onWatched(card)} aria-label={`Watched ${card.show.name} ${code(card)}`}>
      Watched
    </Button>
  );
}

// One show in the home row: the still above, the one button below.
function NextEpisodeCard({ card, isBusy, onWatched, onStop, className }) {
  return (
    <article className={cn("flex min-w-0 flex-col", className)}>
      <Still card={card} className="w-full" />
      <div className="mt-2">
        <Facts card={card} summary={waiting(card)} isBusy={isBusy} onStop={onStop} />
      </div>
      <WatchedButton card={card} isBusy={isBusy} onWatched={onWatched} className="mt-1 w-full" />
    </article>
  );
}

// One show on a list page: a ruled row, which can also take many episodes at once.
export function NextEpisodeRow({ card, isBusy, onWatched, onStop, onUpTo }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border py-3">
      <Still card={card} className="w-24 sm:w-40" />
      <div className="min-w-0 flex-1">
        <Facts card={card} summary={progressSoFar(card)} isBusy={isBusy} onStop={onStop} />
      </div>
      <div className="flex w-full gap-2 sm:w-40 sm:flex-col">
        <WatchedButton card={card} isBusy={isBusy} onWatched={onWatched} className="flex-1 sm:flex-none" />
        <Button variant="outline" size="sm" className="flex-1 sm:flex-none" disabled={isBusy} onClick={() => onUpTo(card)} aria-label={`Watched ${card.show.name} up to an episode`}>
          Watched up to…
        </Button>
      </div>
    </li>
  );
}

// What was just done to a card, with the way back.
export function LastAction({ action, onUndo }) {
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

export default NextEpisodeCard;
