import { Link } from "react-router-dom";
import PosterThumb from "../home/PosterThumb.jsx";
import Button from "../ui/Button.jsx";
import ScrollBox from "../ui/ScrollBox.jsx";
import { FilmIcon, TvIcon, XIcon } from "../icons/index.jsx";

function FollowedRow({ item, isPending, onUnfollow, onUndo }) {
  return (
    <li className="flex items-center gap-3 border-b border-border py-2">
      <Link to={item.to} className={`group flex min-w-0 flex-1 items-center gap-3 ${isPending ? "opacity-50" : ""}`}>
        <PosterThumb posterPath={item.posterPath} nsfw={item.nsfw} className="h-14 w-[37px]" fallback={item.type === "movie" ? <FilmIcon size={12} /> : <TvIcon size={12} />} />
        <span className="line-clamp-2 text-sm font-semibold leading-tight text-white underline-offset-4 group-hover:underline">{item.title}</span>
      </Link>
      {isPending ? (
        <Button variant="outline" size="xs" onClick={() => onUndo(item.type, item.id)}>Undo</Button>
      ) : (
        <button
          type="button"
          onClick={() => onUnfollow(item.type, item.id)}
          aria-label={`Unfollow ${item.title}`}
          title={`Unfollow ${item.title}`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border text-text-muted transition-colors hover:border-red-600 hover:text-red-300"
        >
          <XIcon size={14} />
        </button>
      )}
    </li>
  );
}

// What the calendar is built from. Beside the month on wide screens it takes the
// month's height and scrolls inside.
//   items — [{ type: "show" | "movie", id, title, posterPath, nsfw, to }]
function FollowedList({ items, usage, pending, onUnfollow, onUndo }) {
  return (
    <aside className="relative min-w-0" aria-label="Followed">
      <div className="flex flex-col lg:absolute lg:inset-0">
        <div className="flex items-baseline justify-between gap-3 border-b-2 border-ink pb-2">
          <h2 className="text-xl font-extrabold tracking-tight text-white">Followed</h2>
          <Link to="/follows" className="text-sm font-semibold text-text-muted underline-offset-4 hover:text-white hover:underline">Manage follows</Link>
        </div>
        <p className="flex flex-wrap gap-x-4 py-2 text-xs text-text-muted">
          {usage.map((line) => <span key={line}>{line}</span>)}
        </p>
        {items.length === 0 ? (
          <p className="text-sm text-text-muted">Nothing followed yet.</p>
        ) : (
          <ScrollBox className="max-h-[36rem] lg:max-h-none lg:flex-1">
            <ul>
              {items.map((item) => (
                <FollowedRow key={`${item.type}-${item.id}`} item={item} isPending={pending.has(`${item.type}-${item.id}`)} onUnfollow={onUnfollow} onUndo={onUndo} />
              ))}
            </ul>
          </ScrollBox>
        )}
      </div>
    </aside>
  );
}

export default FollowedList;
