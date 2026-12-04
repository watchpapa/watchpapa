import { Link } from "react-router-dom";
import { HeartDisplay } from "../rating/HeartDisplay.jsx";
import { tmdbImg } from "../../lib/tmdbImage.js";


const TYPE_BADGE = {
  movie: { label: "Movie", color: "text-sky-400 border-sky-900/50 bg-sky-900/20" },
  show: { label: "Show", color: "text-violet-400 border-violet-900/50 bg-violet-900/20" },
  season: { label: "Season", color: "text-amber-400 border-amber-900/50 bg-amber-900/20" },
  episode: { label: "Episode", color: "text-green-400 border-green-900/50 bg-green-900/20" },
};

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
      title: `${show?.name ?? "Unknown Show"} — ${rating.season.name}`,
      poster: rating.season.poster_path ?? show?.poster_path,
      year: rating.season.air_date?.slice(0, 4),
      to: `/shows/${show?.id}/seasons/${rating.season.season_number}`,
    };
  }
  if (rating.media_type === "episode" && rating.episode) {
    const show = rating.episode.season?.show;
    return {
      type: "episode",
      title: `${show?.name ?? "Unknown Show"} — ${rating.episode.name}`,
      poster: show?.poster_path,
      year: rating.episode.air_date?.slice(0, 4),
      to: show?.id
        ? `/shows/${show.id}/seasons/${rating.episode.season_number}/episodes/${rating.episode.episode_number}`
        : "/",
    };
  }
  // Not yet hydrated (card still loading) — render a lightweight placeholder so
  // the grid doesn't collapse.
  if (rating.media_type) {
    return { type: rating.media_type, title: "…", poster: null, year: null, to: "/" };
  }
  return null;
}

export function ProfileRatingCard({ rating }) {
  const meta = getItemMeta(rating);
  if (!meta) return null;
  const badge = TYPE_BADGE[meta.type];
  const ratedOn = rating.created_at
    ? new Date(rating.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : null;

  return (
    <Link
      to={meta.to}
      className="group flex flex-col overflow-hidden rounded-xl border border-border/50 bg-surface transition hover:border-border-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-surface-2">
        {meta.poster ? (
          <img
            src={tmdbImg(meta.poster, "w185")}
            alt={meta.title}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-border-strong">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
              <rect x="2" y="3" width="20" height="14" rx="2" />
              <path d="M8 21h8M12 17v4" />
            </svg>
          </div>
        )}
        {/* Rating overlay */}
        <div className="absolute bottom-0 inset-x-0 flex items-center gap-1 bg-gradient-to-t from-black/90 to-transparent px-2 pb-2 pt-6">
          <HeartDisplay value={rating.value} size="sm" />
          <span className="text-[11px] font-bold tabular-nums text-text-strong">{rating.value}/10</span>
        </div>
      </div>
      <div className="p-2">
        <p className="truncate text-xs font-semibold leading-tight text-text-strong">{meta.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
          {ratedOn && <span className="text-[10px] text-text-muted">{ratedOn}</span>}
          {meta.year && <span className="text-[10px] text-text-muted">{meta.year}</span>}
          <span className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold ${badge.color}`}>
            {badge.label}
          </span>
        </div>
      </div>
    </Link>
  );
}
