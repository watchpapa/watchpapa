import { Link } from "react-router-dom";
import { tmdbImg } from "../../lib/tmdbImage.js";

// Poster + name only — a collection has no follow/watchlist/rating affordances,
// so it doesn't belong to components/home/MediaCard.jsx (movie/show specific).
function CollectionCard({ id, name, posterPath }) {
  const imgSrc = posterPath ? tmdbImg(posterPath, "w300") : null;

  return (
    <Link to={`/collections/${id}`} className="group/card block w-full min-w-0">
      <span className="block aspect-[2/3] overflow-hidden rounded-md bg-surface-3">
        {imgSrc ? (
          <img src={imgSrc} alt="" className="h-full w-full object-cover transition-opacity group-hover/card:opacity-80" loading="lazy" />
        ) : (
          <span className="flex h-full w-full items-center justify-center px-3 text-center text-sm font-semibold text-text-muted">{name}</span>
        )}
      </span>
      <span className="mt-2 line-clamp-2 text-sm font-semibold leading-tight text-white underline-offset-4 group-hover/card:underline">{name}</span>
    </Link>
  );
}

export default CollectionCard;
