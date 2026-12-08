// Whether a title is out, so that there is something to have rated or watched.
// An announced one often has no date at all, which must not read as out.

const hasArrived = (day, today) => Boolean(day) && day <= today;

export const isMovieOut = (movie, today) => (movie.release_date ? movie.release_date <= today : movie.status === "Released");

export const isShowOut = (show, today) => hasArrived(show.first_air_date, today) || Boolean(show.last_episode_to_air);

// TMDB lacks the day of some old seasons and episodes: the newest aired episode of
// the show vouches for those before it.
export function isSeasonOut(season, show, today) {
  if (season.air_date) return season.air_date <= today;
  return season.season_number <= (show.last_episode_to_air?.season_number ?? -1);
}

export function isEpisodeOut(episode, show, today) {
  if (episode.air_date) return episode.air_date <= today;
  const last = show.last_episode_to_air;
  if (!last) return false;
  if (episode.season_number !== last.season_number) return episode.season_number < last.season_number;
  return episode.episode_number <= last.episode_number;
}
