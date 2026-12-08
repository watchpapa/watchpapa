import { usePreferences } from "../../features/preferences/PreferencesContext.jsx";
import { cn } from "../../lib/cn.js";
import { tmdbImg } from "../../lib/tmdbImage.js";

// The small poster in a list row or on a shelf (`size` is the TMDB width). Like the poster cards, it follows the "Blur
// NSFW posters" setting; the title's own page shows it.
function PosterThumb({ posterPath, nsfw = false, className, fallback = null, size = "w185" }) {
  const { blurNsfw } = usePreferences();
  const src = tmdbImg(posterPath, size);
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface-3 text-text-faint", className)}>
      {src ? (
        <img src={src} alt="" loading="lazy" className={cn("h-full w-full object-cover", nsfw && blurNsfw && "scale-110 blur-md")} />
      ) : (
        fallback
      )}
    </span>
  );
}

export default PosterThumb;
