// The rules of the watch diary for shows, seasons and episodes.

// The watch_log row of a title. A season or episode also names its show.
export function watchRow(profileId, { mediaType, tmdbId, showId, seasonNumber, episodeNumber }) {
  const row = { profile_id: profileId, media_type: mediaType, tmdb_id: tmdbId };
  if (mediaType !== "season" && mediaType !== "episode") return row;
  const part = { ...row, tmdb_show_id: showId, season_number: seasonNumber };
  return mediaType === "episode" ? { ...part, episode_number: episodeNumber } : part;
}

// Why a show or season watch cannot be saved, or null. Days are "YYYY-MM-DD" or "".
export function rangeProblem(startedAt, finishedAt, today) {
  if (!startedAt && !finishedAt) return "Choose a start day, a finish day or both.";
  if (startedAt > today || finishedAt > today) return "A watch cannot be in the future.";
  if (startedAt && finishedAt && startedAt > finishedAt) return "The start is after the finish.";
  return null;
}

// A whole made of parts. One part with no known day leaves the whole without dates.
const rangeOf = (ranges) => {
  if (ranges.some((range) => !range.to)) return { from: null, to: null };
  return {
    from: ranges.map((range) => range.from).sort()[0],
    to: ranges.map((range) => range.to).sort().at(-1),
  };
};

// A season is watched once as many different episodes are logged as it has.
// Counted, not matched by number: some shows number their episodes across seasons.
export function seasonFromEpisodes(parts, { season_number: seasonNumber, episode_count: episodeCount }) {
  const firstDays = new Map();
  for (const row of parts) {
    if (row.media_type !== "episode" || row.season_number !== seasonNumber) continue;
    const known = firstDays.get(row.episode_number);
    // A dated watch says more than an undated one of the same episode.
    if (!known || (row.watched_at && row.watched_at < known)) firstDays.set(row.episode_number, row.watched_at);
  }
  if (!episodeCount || firstDays.size < episodeCount) return null;
  return rangeOf([...firstDays.values()].map((day) => ({ from: day, to: day })));
}

// The first dated watch of the season as a whole, else what its episodes say,
// else that it was watched at some time.
function seasonWatched(parts, season) {
  const own = parts.filter((row) => row.media_type === "season" && row.season_number === season.season_number);
  const [first] = own.filter((row) => row.watched_at).sort((a, b) => a.watched_at.localeCompare(b.watched_at));
  if (first) return { from: first.started_at ?? first.watched_at, to: first.watched_at };
  const fromEpisodes = seasonFromEpisodes(parts, season);
  if (fromEpisodes?.to) return fromEpisodes;
  return own.some((row) => row.is_undated) ? { from: null, to: null } : fromEpisodes;
}

// A show is watched once every numbered season with episodes is. Specials are extra.
export function showFromSeasons(parts, seasons) {
  const watched = seasons
    .filter((season) => season.season_number > 0 && season.episode_count > 0)
    .map((season) => seasonWatched(parts, season));
  if (watched.length === 0 || watched.includes(null)) return null;
  return rangeOf(watched);
}

// Whether the newest watch of this season or episode is what made the show
// watched: a rewatch of a show already seen completes nothing.
export function completesShow(parts, seasons, { mediaType, seasonNumber, episodeNumber }) {
  if (!showFromSeasons(parts, seasons)) return false;
  const [newest] = parts
    .filter((row) => row.media_type === mediaType && row.season_number === seasonNumber)
    .filter((row) => mediaType !== "episode" || row.episode_number === episodeNumber)
    .sort((a, b) => b.id - a.id);
  return Boolean(newest) && !showFromSeasons(parts.filter((row) => row !== newest), seasons);
}
