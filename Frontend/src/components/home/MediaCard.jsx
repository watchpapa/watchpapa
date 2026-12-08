import { useState } from "react";
import { Link } from "react-router-dom";
import QuickFollow from "./QuickFollow.jsx";
import { tmdbImg } from "../../lib/tmdbImage.js";
import { usePreferences } from "../../features/preferences/PreferencesContext.jsx";

const TYPE_LABELS = { movie: "Movie", show: "Show" };

function MediaCard({ id, type, title, posterPath, isFollowing = false, onFollowToggle, isAuthenticated, customTo, releaseLabel, followBlockedLabel = null, nsfw = false, blurDisabled = false, hideType = false, year = null }) {
  const imgSrc = posterPath ? tmdbImg(posterPath, "w300") : null;
  const to = customTo ?? (type === "movie" ? `/movies/${id}` : `/shows/${id}`);
  const [revealed, setRevealed] = useState(false);
  // blurDisabled lets a page that's already gated on adult content itself (the
  // /adult page, behind its own warning) skip the blur entirely — blurring is
  // for nsfw titles turning up unexpectedly alongside regular browse content.
  const { blurNsfw } = usePreferences();
  const blurred = nsfw && blurNsfw && !blurDisabled && !revealed;
  const status = releaseLabel ?? (isFollowing ? null : followBlockedLabel);

  return (
    <article className="group/card w-full min-w-0">
      <div className="relative">
        <Link to={to} className="relative block aspect-[2/3] overflow-hidden rounded-md bg-surface-3">
          {imgSrc ? (
            <img src={imgSrc} alt={title} className={`h-full w-full object-cover transition-opacity group-hover/card:opacity-80 ${blurred ? "scale-110 blur-xl" : ""}`} loading="lazy" />
          ) : (
            <span className="flex h-full w-full items-center justify-center px-3 text-center text-sm font-semibold text-text-muted">{title}</span>
          )}

          {/* NSFW blur — a click reveals just this card (doesn't touch the
              "Blur NSFW posters" setting, which stays on for every other card). */}
          {blurred && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setRevealed(true);
              }}
              className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-bg/60 text-center text-sm font-bold text-white"
            >
              <span>18+</span>
              <span className="text-xs font-normal">Tap to reveal</span>
            </button>
          )}
        </Link>
        <QuickFollow
          title={title}
          isFollowing={isFollowing}
          onToggle={onFollowToggle}
          isAuthenticated={isAuthenticated}
          blockedLabel={followBlockedLabel}
          className="absolute bottom-1.5 right-1.5"
        />
      </div>

      <Link to={to} tabIndex={-1} className="mt-2 block">
        <p className="line-clamp-2 text-sm font-semibold leading-tight text-white underline-offset-4 group-hover/card:underline">{title}</p>
      </Link>
      <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-text-muted">
        {!hideType && TYPE_LABELS[type] && <span>{TYPE_LABELS[type]}</span>}
        {year && <span>{year}</span>}
        {status && <span>{status}</span>}
      </p>
    </article>
  );
}

export default MediaCard;
