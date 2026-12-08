import { Link } from "react-router-dom";

// What one release says and where it leads.
function describe(entry) {
  if (entry.type === "season_group") {
    return {
      to: `/shows/${entry.showId}/seasons/${entry.seasonNumber}`,
      title: entry.showName,
      detail: `Season ${entry.seasonNumber}, ${entry.count} episodes`,
    };
  }
  if (entry.type === "episode") {
    return {
      to: `/shows/${entry.showId}/seasons/${entry.seasonNumber}/episodes/${entry.episodeNumber}`,
      title: entry.showName,
      detail: entry.seasonNumber != null ? `S${entry.seasonNumber}E${entry.episodeNumber}` : `E${entry.episodeNumber}`,
      hint: `${entry.showName}: ${entry.name}`,
    };
  }
  return { to: `/movies/${entry.movieId}`, title: entry.name, detail: "Movie" };
}

function CalendarEntry({ entry }) {
  const { to, title, detail, hint } = describe(entry);
  return (
    <Link to={to} className="group block leading-tight" title={hint ?? `${title}, ${detail}`}>
      <span className="line-clamp-2 break-words text-xs font-bold text-white underline-offset-4 group-hover:underline">{title}</span>
      <span className="block text-xs text-text-muted">{detail}</span>
    </Link>
  );
}

export default CalendarEntry;
