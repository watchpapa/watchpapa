// The rules of the watch diary for shows, seasons and episodes.
import { localDay } from "./watchActivity.js";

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

// How many episodes of a season are out. `lastEpisode` is TMDB's newest aired
// one; without it only the day a season started is known.
function airedEpisodes({ season_number: seasonNumber, episode_count: episodeCount, air_date: airDate }, lastEpisode, today) {
  if (!lastEpisode || seasonNumber === 0) return airDate && airDate <= today ? episodeCount : 0;
  if (seasonNumber < lastEpisode.season_number) return episodeCount;
  if (seasonNumber > lastEpisode.season_number) return 0;
  return Math.min(episodeCount, lastEpisode.episode_number);
}

// The days the show was marked watched as a whole: by a watch, or by a rating
// unless you are still in the middle of it.
function wholeShowDays(watches, ratings, today) {
  const own = watches.filter((row) => row.media_type === "show");
  const days = own.filter((row) => row.watched_at || row.is_undated).map((row) => row.watched_at ?? today);
  if (own.some((row) => !row.watched_at && !row.is_undated)) return days;
  return [...days, ...ratings.filter((row) => row.media_type === "show").map((row) => localDay(row.created_at))];
}

// What was watched or rated of one season: finished watches only.
const seenOfSeason = (watches, ratings, seasonNumber) =>
  [...watches.filter((row) => row.watched_at || row.is_undated), ...ratings].filter((row) => row.season_number === seasonNumber);

const episodeNumbers = (rows) => new Set(rows.filter((row) => row.media_type === "episode").map((row) => row.episode_number));

function seasonProgress(season, { lastEpisode, watches, ratings, today, showDays }) {
  const seen = seenOfSeason(watches, ratings, season.season_number);
  const episodes = episodeNumbers(seen);
  const total = Math.max(airedEpisodes(season, lastEpisode, today), Math.min(episodes.size, season.episode_count));

  const isCoveredByShow = season.season_number > 0 && showDays.some((day) => (season.air_date ?? day) <= day);
  const isWholeSeason = isCoveredByShow || seen.some((row) => row.media_type === "season");
  return { watched: isWholeSeason ? total : Math.min(episodes.size, total), total };
}

// Episodes seen out of those aired, for each season and for the show. Specials
// are extra, as everywhere.
export function showProgress({ seasons, lastEpisode, watches, ratings, today }) {
  const showDays = wholeShowDays(watches, ratings, today);
  const context = { lastEpisode, watches, ratings, today, showDays };
  const bySeason = new Map(seasons.map((season) => [season.season_number, seasonProgress(season, context)]));
  const numbered = [...bySeason].filter(([seasonNumber]) => seasonNumber > 0).map(([, progress]) => progress);
  const sum = (key) => numbered.reduce((all, progress) => all + progress[key], 0);
  return { watched: sum("watched"), total: sum("total"), bySeason };
}

// What to log so that everything up to and including episode `upTo` of the show
// counts as seen. `episodes` are the aired ones of that season; returns targets
// for `watchRow`.
export function catchUp({ showId, seasons, episodes, upTo, watches, ratings, today }) {
  const numbered = seasons.filter((season) => season.season_number > 0 && season.episode_count > 0);
  const chosen = numbered.find((season) => season.season_number === upTo.seasonNumber);
  if (!chosen) throw new RangeError(`catchUp: the show has no season ${upTo.seasonNumber}`);

  const { bySeason } = showProgress({ seasons, lastEpisode: null, watches, ratings, today });
  const isSeen = ({ season_number: seasonNumber }) => {
    const { watched, total } = bySeason.get(seasonNumber);
    return total > 0 && watched === total;
  };
  const asSeason = (season) => ({ mediaType: "season", tmdbId: season.id, showId, seasonNumber: season.season_number });
  const earlier = numbered.filter((season) => season.season_number < chosen.season_number && !isSeen(season)).map(asSeason);
  if (isSeen(chosen)) return earlier;

  const upToHere = episodes.filter((episode) => episode.episode_number <= upTo.episodeNumber);
  if (upToHere.length >= chosen.episode_count) return [...earlier, asSeason(chosen)];

  const logged = episodeNumbers(seenOfSeason(watches, ratings, chosen.season_number));
  const rest = upToHere
    .filter((episode) => !logged.has(episode.episode_number))
    .map((episode) => ({ mediaType: "episode", tmdbId: episode.id, showId, seasonNumber: chosen.season_number, episodeNumber: episode.episode_number }));
  return [...earlier, ...rest];
}
