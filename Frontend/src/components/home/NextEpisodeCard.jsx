import { Link } from "react-router-dom";
import Button from "../ui/Button.jsx";
import PosterThumb from "./PosterThumb.jsx";
import { ProgressBar } from "../watchlist/WatchProgress.jsx";
import { cn } from "../../lib/cn.js";

const code = ({ seasonNumber, episode }) => `S${seasonNumber} E${episode.episode_number}`;

const episodes = (count, kind) => `${count} ${kind}${count === 1 ? "episode" : "episodes"}`;

// What the card says is waiting: the new ones once you had been up to date.
const waiting = ({ newCount, left }) => (newCount > 0 ? episodes(newCount, "new ") : `${episodes(left, "")} left`);

// One show with its next episode, and the two things you can say about it.
function NextEpisodeCard({ card, isBusy, onWatched, onStop, className }) {
  const { showId, show, episode, seasonNumber, watched, total, isNew } = card;
  const showPath = `/shows/${showId}`;
  const episodePath = `${showPath}/seasons/${seasonNumber}/episodes/${episode.episode_number}`;
  return (
    <article className={cn("flex min-w-0 flex-col", className)}>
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
        <span>{waiting(card)}</span>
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
