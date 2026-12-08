import { RatingSidebar } from "../rating/RatingSidebar.jsx";
import { RatingHistogram } from "../rating/RatingHistogram.jsx";
import RatingHistoryPanel from "../rating/RatingHistoryPanel.jsx";
import { ObservedRatingsPanel } from "../observe/ObservedRatingsPanel.jsx";
import WatchedPanel, { UndatedPrompt } from "../watchlist/WatchedPanel.jsx";
import AddToWatchlistButton from "../watchlist/AddToWatchlistButton.jsx";
import WatchProgress from "../watchlist/WatchProgress.jsx";
import Button from "../ui/Button.jsx";
import ActionChip from "../ui/ActionChip.jsx";
import { ShareIcon } from "../icons/index.jsx";
import { cn } from "../../lib/cn.js";

// "Your activity" — the one card that replaces the old stack of seven
// self-margined widgets. Owns all spacing; children render flush.
//   rating    { mediaType, entityId, isUnreleased, tmdbShowId?, seasonNumber?, episodeNumber? }
//   watched   { log (useWatchLog), impliedWatched? } or undefined
//   watchlist { mediaType, entityId } or undefined
//   onShare   () => void or undefined
//   progress  { watched, total, newEpisodes } of a show or season, shown once something is watched
//   onCatchUp () => void, offers marking a show up to an episode, or undefined
function MediaActionPanel({ session, onAuthPrompt, rating, watched, watchlist, onShare, progress, onCatchUp, tmdbVoteAvg, className }) {
  const chips = [watched, watchlist, onShare].filter(Boolean).length;

  return (
    <section aria-label="Your activity" className={cn("border-t-2 border-ink pt-3", className)}>
      <RatingSidebar
        mediaType={rating.mediaType}
        entityId={rating.entityId}
        session={session}
        onAuthPrompt={onAuthPrompt}
        isUnreleased={rating.isUnreleased}
        tmdbShowId={rating.tmdbShowId}
        seasonNumber={rating.seasonNumber}
        episodeNumber={rating.episodeNumber}
      />

      {chips > 0 && (
        <div className={cn("mt-4 grid gap-2", chips === 3 ? "grid-cols-3" : chips === 2 ? "grid-cols-2" : "grid-cols-1")}>
          {watched && <WatchedPanel key={watched.log.tmdbId} {...watched} newEpisodes={progress?.newEpisodes} isUnreleased={rating.isUnreleased} session={session} onAuthPrompt={onAuthPrompt} />}
          {watchlist && (
            <AddToWatchlistButton
              variant="chip"
              mediaType={watchlist.mediaType}
              entityId={watchlist.entityId}
              session={session}
              onAuthPrompt={onAuthPrompt}
            />
          )}
          {onShare && <ActionChip icon={ShareIcon} label="Share" onClick={onShare} />}
        </div>
      )}
      {watched && !rating.isUnreleased && <UndatedPrompt key={watched.log.tmdbId} log={watched.log} session={session} />}
      {progress?.watched > 0 && <WatchProgress watched={progress.watched} total={progress.total} className="mt-4" />}
      {onCatchUp && (
        <Button variant="outline" size="sm" full className="mt-3" onClick={onCatchUp}>
          Mark where you are up to
        </Button>
      )}

      <div className="mt-4">
        <RatingHistogram mediaType={rating.mediaType} entityId={rating.entityId} tmdbVoteAvg={tmdbVoteAvg} />
      </div>

      <div className="mt-2 space-y-1">
        <RatingHistoryPanel mediaType={rating.mediaType} entityId={rating.entityId} session={session} />
        <ObservedRatingsPanel mediaType={rating.mediaType} entityId={rating.entityId} session={session} />
      </div>
    </section>
  );
}

export default MediaActionPanel;
