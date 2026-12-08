import { Link } from "react-router-dom";
import PosterThumb from "../home/PosterThumb.jsx";
import Button from "../ui/Button.jsx";
import { HeartDisplay } from "../rating/HeartDisplay.jsx";
import { BookmarkIcon, CheckIcon } from "../icons/index.jsx";
import { shortDay } from "../../lib/dates.js";

// What the viewer did with this title.
function Record({ entry }) {
  const { rating, ratedOn, watchedOn, watchCount, watchingSince, isSeen } = entry;
  if (!isSeen && !watchingSince) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-sm text-text-muted">
      {rating !== null && (
        <>
          <span className="flex items-center gap-2">
            <HeartDisplay value={rating} size="sm" />
            <span className="font-semibold text-white">{rating}/10</span>
          </span>
          <span>Rated {shortDay(ratedOn)}</span>
        </>
      )}
      {watchedOn && <span>Watched {shortDay(watchedOn)}</span>}
      {watchCount > 1 && <span>{watchCount} watches</span>}
      {isSeen && !watchedOn && rating === null && <span>Watched, date unknown</span>}
      {!isSeen && watchingSince && <span>Watching since {shortDay(watchingSince)}</span>}
    </div>
  );
}

function Actions({ entry, isListed, isPending, onMarkSeen, onUndo, onList }) {
  const { isSeen, canUndo, watchingSince } = entry;
  if (canUndo) {
    return (
      <Button variant="ghost" size="xs" loading={isPending} onClick={onUndo}>
        Undo
      </Button>
    );
  }
  if (isSeen) return null;
  return (
    <>
      {!watchingSince && (
        <Button variant="outline" size="xs" icon={CheckIcon} loading={isPending} onClick={onMarkSeen}>
          Seen it
        </Button>
      )}
      {isListed ? (
        <Link to="/watchlists" className="px-2.5 text-xs font-semibold text-text-muted underline underline-offset-4 hover:text-white">
          On your watchlist
        </Link>
      ) : (
        <Button variant="ghost" size="xs" icon={BookmarkIcon} disabled={isPending} onClick={onList}>
          Watchlist
        </Button>
      )}
    </>
  );
}

// One place on the list: rank, poster, then the title with the viewer's record
// and what can be done about it.
export default function TopRow({ entry, path, ...actions }) {
  const { title, rank } = entry;
  return (
    <li className="grid grid-cols-[2.75rem_4rem_minmax(0,1fr)] items-center gap-x-4 border-b border-border py-3 sm:grid-cols-[3.5rem_5rem_minmax(0,1fr)]">
      <span className="text-right text-2xl font-black tabular-nums tracking-tight text-white sm:text-3xl">{rank}</span>
      <Link to={path} tabIndex={-1} aria-hidden="true">
        <PosterThumb posterPath={title.poster_path} nsfw={title.nsfw} size="w154" className="aspect-[2/3] w-full" />
      </Link>
      <div className="min-w-0">
        <Link to={path} className="line-clamp-2 text-base font-extrabold tracking-tight text-white underline-offset-4 hover:underline sm:text-lg">
          {title.title}
        </Link>
        <p className="flex flex-wrap gap-x-4 text-sm text-text-muted">
          {title.year && <span>{title.year}</span>}
          <span>TMDB {Number(title.tmdb_vote_avg).toFixed(1)}</span>
        </p>
        <Record entry={entry} />
        <div className="mt-2 flex flex-wrap items-center gap-2 empty:hidden">
          <Actions entry={entry} {...actions} />
        </div>
      </div>
    </li>
  );
}
