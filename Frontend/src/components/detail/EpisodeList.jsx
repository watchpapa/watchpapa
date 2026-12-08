import { Link } from "react-router-dom";
import ScrollBox from "../ui/ScrollBox.jsx";
import { TvIcon } from "../icons/index.jsx";
import { longDate } from "../../lib/dates.js";
import { tmdbImg } from "../../lib/tmdbImage.js";

function EpisodeRow({ episode, to }) {
  const still = tmdbImg(episode.poster_path, "w300");
  return (
    <li className="border-b border-border">
      <Link to={to} className="group flex gap-3 py-3 transition-colors hover:bg-surface-2 sm:gap-4">
        <span className="flex aspect-video w-28 shrink-0 items-center justify-center self-start overflow-hidden rounded-sm bg-surface-3 text-text-faint sm:w-40">
          {still ? <img src={still} alt="" className="h-full w-full object-cover" loading="lazy" /> : <TvIcon size={18} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold leading-tight text-white underline-offset-4 group-hover:underline">
            {episode.episode_number}. {episode.name}
          </span>
          <span className="mt-1 flex flex-wrap gap-x-4 text-xs text-text-muted">
            {episode.air_date && <span>{longDate(episode.air_date)}</span>}
            {episode.runtime ? <span>{episode.runtime}m</span> : null}
          </span>
          {episode.overview && <span className="mt-1 line-clamp-2 hidden max-w-[70ch] text-sm text-text sm:block">{episode.overview}</span>}
        </span>
      </Link>
    </li>
  );
}

// Ruled rows of episodes; a long season scrolls inside its section.
function EpisodeList({ episodes, showId, seasonNumber }) {
  return (
    <ScrollBox className="max-h-[min(36rem,70svh)]">
      <ol>
        {episodes.map((episode) => (
          <EpisodeRow key={episode.id} episode={episode} to={`/shows/${showId}/seasons/${seasonNumber}/episodes/${episode.episode_number}`} />
        ))}
      </ol>
    </ScrollBox>
  );
}

export default EpisodeList;
