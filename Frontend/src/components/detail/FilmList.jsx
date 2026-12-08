import { Link } from "react-router-dom";
import PosterThumb from "../home/PosterThumb.jsx";
import QuickFollow from "../home/QuickFollow.jsx";
import { FilmIcon } from "../icons/index.jsx";
import { longDate } from "../../lib/dates.js";

function FilmRow({ film, number, isAuthenticated }) {
  return (
    <li className="flex items-center gap-3 border-b border-border py-3 sm:gap-4">
      <Link to={`/movies/${film.id}`} className="group flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
        <span className="w-7 shrink-0 text-lg font-black tabular-nums text-text-muted">{number}</span>
        <PosterThumb posterPath={film.posterPath} nsfw={film.nsfw} className="h-24 w-16" fallback={<FilmIcon size={18} />} />
        <span className="min-w-0 flex-1">
          <span className="block font-bold leading-tight text-white underline-offset-4 group-hover:underline">{film.title}</span>
          <span className="mt-1 flex flex-wrap gap-x-4 text-xs text-text-muted">
            <span>{film.date ? longDate(film.date) : "No release date yet"}</span>
          </span>
          {film.overview && <span className="mt-1 line-clamp-2 hidden max-w-[70ch] text-sm text-text sm:block">{film.overview}</span>}
        </span>
      </Link>
      <QuickFollow
        title={film.title}
        isFollowing={film.isFollowing}
        onToggle={film.onFollowToggle}
        isAuthenticated={isAuthenticated}
        blockedLabel={film.followBlockedLabel}
      />
    </li>
  );
}

// A collection's films as numbered rows, in the order they came out: left to
// right in two columns on wide screens.
function FilmList({ films, isAuthenticated }) {
  return (
    <ol className="grid grid-cols-1 gap-x-12 lg:grid-cols-2">
      {films.map((film, i) => <FilmRow key={film.id} film={film} number={i + 1} isAuthenticated={isAuthenticated} />)}
    </ol>
  );
}

export default FilmList;
