import { Link } from "react-router-dom";
import { tmdbImg } from "../../lib/tmdbImage.js";

// Poster + name only — a collection has no follow/watchlist/rating affordances,
// so it doesn't belong to components/home/MediaCard.jsx (movie/show specific:
// hardcoded "Movie"/"Show" type badge, follow button, NSFW blur).
function CollectionCard({ id, name, posterPath }) {
  const imgSrc = posterPath ? tmdbImg(posterPath, "w300") : null;

  return (
    <Link
      to={`/collections/${id}`}
      className="group/card flex w-[100px] flex-shrink-0 flex-col gap-1.5 sm:w-[132px] sm:gap-2 lg:w-[150px]"
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-border bg-surface-2 transition duration-300 group-hover/card:border-border-hover">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={name}
            className="h-full w-full object-cover transition-transform duration-500"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-b from-surface-3 to-surface px-3">
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--color-border-hover)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="6" width="20" height="14" rx="2" />
              <path d="M8 6V4M16 6V4M2 10h20" />
            </svg>
            <span className="text-center text-xs font-medium leading-tight text-text-faint line-clamp-3">{name}</span>
          </div>
        )}
      </div>
      <p className="truncate text-xs font-semibold text-white sm:text-sm">{name}</p>
    </Link>
  );
}

export default CollectionCard;
