import { UserIcon } from "../icons/index.jsx";
import { cn } from "../../lib/cn.js";
import { tmdbImg } from "../../lib/tmdbImage.js";

// A person's photo, cropped from the top so heads are not cut off.
function Portrait({ photoPath, size, iconSize, className, loading = "lazy" }) {
  return (
    <span className={cn("flex items-center justify-center overflow-hidden bg-surface-3 text-text-faint", className)}>
      {photoPath ? (
        <img src={tmdbImg(photoPath, size)} alt="" className="h-full w-full object-cover object-top transition-opacity group-hover:opacity-80" loading={loading} />
      ) : (
        <UserIcon size={iconSize} />
      )}
    </span>
  );
}

export default Portrait;
