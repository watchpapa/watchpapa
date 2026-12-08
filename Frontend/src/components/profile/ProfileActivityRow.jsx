import { Link } from "react-router-dom";
import { HeartDisplay } from "../rating/HeartDisplay.jsx";

import PosterThumb from "../home/PosterThumb.jsx";
import { FilmIcon, TvIcon } from "../icons/index.jsx";
import { activityLabel, localDay } from "../../lib/watchActivity.js";

const TYPE_LABELS = { movie: "Movie", show: "Show", season: "Season", episode: "Episode" };

// The ruled list the rows sit in.
export const ACTIVITY_GRID = "grid grid-cols-1 gap-x-8 md:grid-cols-2 xl:grid-cols-3";

function getItemMeta(rating) {
  if (rating.media_type === "movie" && rating.movie) {
    return {
      type: "movie",
      title: rating.movie.title,
      poster: rating.movie.poster_path,
      year: rating.movie.release_date?.slice(0, 4),
      to: `/movies/${rating.movie.id}`,
    };
  }
  if (rating.media_type === "show" && rating.show) {
    return {
      type: "show",
      title: rating.show.name,
      poster: rating.show.poster_path,
      year: rating.show.first_air_date?.slice(0, 4),
      to: `/shows/${rating.show.id}`,
    };
  }
  if (rating.media_type === "season" && rating.season) {
    const show = rating.season.show;
    return {
      type: "season",
      title: `${show?.name ?? "Unknown Show"}, ${rating.season.name}`,
      poster: rating.season.poster_path ?? show?.poster_path,
      year: rating.season.air_date?.slice(0, 4),
      to: `/shows/${show?.id}/seasons/${rating.season.season_number}`,
    };
  }
  if (rating.media_type === "episode" && rating.episode) {
    const show = rating.episode.season?.show;
    return {
      type: "episode",
      title: `${show?.name ?? "Unknown Show"}, ${rating.episode.name}`,
      poster: show?.poster_path,
      year: rating.episode.air_date?.slice(0, 4),
      to: show?.id
        ? `/shows/${show.id}/seasons/${rating.episode.season_number}/episodes/${rating.episode.episode_number}`
        : "/",
    };
  }
  // Not yet hydrated (card still loading) — render a lightweight placeholder so
  // the list doesn't collapse.
  if (rating.media_type) {
    return { type: rating.media_type, title: "…", poster: null, year: null, to: "/" };
  }
  return null;
}

function formatDay(day) {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// One title a user rated, watched, or both. `entry` is a rating row, or a merged
// entry from mergeActivity, with the title's card filled in.
export function ProfileActivityRow({ entry }) {
  const meta = getItemMeta(entry);
  if (!meta) return null;
  const day = entry.date ?? (entry.created_at ? localDay(entry.created_at) : null);
  const label = activityLabel({ value: entry.value ?? null, watchCount: entry.watchCount ?? 0 });

  return (
    <li className="border-b border-border">
      <Link to={meta.to} className="group flex gap-4 py-3">
        <PosterThumb posterPath={meta.poster} nsfw={entry.nsfw} className="h-[84px] w-14" fallback={meta.type === "movie" ? <FilmIcon size={16} /> : <TvIcon size={16} />} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-bold leading-snug text-white underline-offset-4 group-hover:underline">{meta.title}</span>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-text-muted">
            <span>{TYPE_LABELS[meta.type]}</span>
            {meta.year && <span>{meta.year}</span>}
            {day && <span>{label} {formatDay(day)}</span>}
          </span>
          {entry.value != null && (
            <span className="mt-1.5 flex items-center gap-2">
              <HeartDisplay value={entry.value} size="sm" />
              <span className="text-sm font-bold tabular-nums text-white">{entry.value}/10</span>
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
