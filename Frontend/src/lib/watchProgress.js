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

// A show is watched once every numbered season that is out is. Specials are extra,
// and a season only announced cannot be waited for.
export function showFromSeasons(parts, seasons, today) {
  const watched = seasons
    .filter((season) => season.season_number > 0 && season.episode_count > 0 && !(season.air_date > today))
    .map((season) => seasonWatched(parts, season));
  if (watched.length === 0 || watched.includes(null)) return null;
  return rangeOf(watched);
}

// Whether the newest watch of this season or episode is what made the show
// watched: a rewatch of a show already seen completes nothing.
export function completesShow(parts, seasons, { mediaType, seasonNumber, episodeNumber }, today) {
  if (!showFromSeasons(parts, seasons, today)) return false;
  const [newest] = parts
    .filter((row) => row.media_type === mediaType && row.season_number === seasonNumber)
    .filter((row) => mediaType !== "episode" || row.episode_number === episodeNumber)
    .sort((a, b) => b.id - a.id);
  return Boolean(newest) && !showFromSeasons(parts.filter((row) => row !== newest), seasons, today);
}

// How many episodes of a season are out. `lastEpisode` is TMDB's newest aired
// one; without it only the day a season started is known.
function airedEpisodes({ season_number: seasonNumber, episode_count: episodeCount, air_date: airDate }, lastEpisode, today) {
  if (!lastEpisode || seasonNumber === 0) return airDate && airDate <= today ? episodeCount : 0;
  if (seasonNumber < lastEpisode.season_number) return episodeCount;
  if (seasonNumber > lastEpisode.season_number) return 0;
  return Math.min(episodeCount, lastEpisode.episode_number);
}

// The day of a mark: the day watched, else the day the watch or rating was saved.
const markDay = (row, today) => row.watched_at ?? (row.created_at ? localDay(row.created_at) : today);

// The days the show was marked watched as a whole: by a watch, or by a rating
// unless you are still in the middle of it.
function wholeShowDays(watches, ratings, today) {
  const own = watches.filter((row) => row.media_type === "show");
  const finished = own.filter((row) => row.watched_at || row.is_undated);
  const isStillWatching = own.length > finished.length;
  const rated = isStillWatching ? [] : ratings.filter((row) => row.media_type === "show");
  return [...finished, ...rated].map((row) => markDay(row, today));
}

// What was watched or rated of one season: finished watches only.
const seenOfSeason = (watches, ratings, seasonNumber) =>
  [...watches.filter((row) => row.watched_at || row.is_undated), ...ratings].filter((row) => row.season_number === seasonNumber);

const episodeNumbers = (rows) => new Set(rows.filter((row) => row.media_type === "episode").map((row) => row.episode_number));

// The newest day the season was marked, by itself or as part of the show, or null.
function newestMarkDay(season, { watches, ratings, today }) {
  const ofShow = season.season_number > 0 ? wholeShowDays(watches, ratings, today) : [];
  const days = [
    ...ofShow.filter((day) => (season.air_date ?? day) <= day),
    ...seenOfSeason(watches, ratings, season.season_number)
      .filter((row) => row.media_type === "season")
      .map((row) => markDay(row, today)),
  ];
  return days.sort().at(-1) ?? null;
}

// Whether a mark of `day` surely stands for the whole season, without looking at
// its episodes: nothing aired since, or the next season had begun. A day before
// the season aired is taken at its word.
const isSurelyWhole = (season, day, { seasons, lastEpisode }) =>
  season.air_date > day ||
  lastEpisode?.air_date <= day ||
  seasons.some((later) => later.season_number > season.season_number && later.air_date <= day);

// What counts as a mark: a finished watch or a rating.
const marksOf = ({ watches, ratings }) => [...watches.filter((row) => row.watched_at || row.is_undated), ...ratings];

// The seasons whose episode air days are needed: to know what their marks stand
// for, and, for the furthest one logged episode by episode, whether the viewer
// was ever up to date.
export function seasonsToDate(diary) {
  const furthest = Math.max(0, ...marksOf(diary).map((row) => row.season_number ?? 0));
  return diary.seasons
    .filter((season) => {
      const day = newestMarkDay(season, diary);
      if (day !== null) return !isSurelyWhole(season, day, diary);
      if (season.season_number !== furthest) return false;
      const logged = episodeNumbers(seenOfSeason(diary.watches, diary.ratings, furthest)).size;
      return logged > 0 && logged < season.episode_count;
    })
    .map((season) => season.season_number);
}

// Which episodes the marks stand for: "all", or the numbers out by the newest one.
function markedEpisodes(season, diary) {
  const day = newestMarkDay(season, diary);
  if (day === null) return [];
  const dated = diary.episodeDays?.get(season.season_number);
  if (!dated || isSurelyWhole(season, day, diary)) return "all";
  return dated.filter((episode) => !(episode.air_date > day)).map((episode) => episode.episode_number);
}

function seasonProgress(season, diary) {
  const { lastEpisode, watches, ratings, today } = diary;
  const episodes = episodeNumbers(seenOfSeason(watches, ratings, season.season_number));
  const total = Math.max(airedEpisodes(season, lastEpisode, today), Math.min(episodes.size, season.episode_count));

  const marked = markedEpisodes(season, diary);
  if (marked === "all") return { watched: total, total };
  return { watched: Math.min(new Set([...episodes, ...marked]).size, total), total };
}

// The highest episode number of a season that is logged, rated or covered by a mark,
// or 0. A season counted as wholly seen has nothing left to find, so its mark adds none.
export function highestSeen(season, diary) {
  const logged = episodeNumbers(seenOfSeason(diary.watches, diary.ratings, season.season_number));
  const marked = markedEpisodes(season, diary);
  return Math.max(0, ...logged, ...(marked === "all" ? [] : marked));
}

// Whether the marks in `diary`, none newer than `day`, cover every episode of the
// season that was out by then.
function coversAllOutBy(season, day, diary) {
  const { watched, total } = seasonProgress(season, diary);
  if (season.air_date > day || watched === total) return true;
  const dated = diary.episodeDays?.get(season.season_number);
  if (!dated) return false;
  const seen = episodeNumbers(seenOfSeason(diary.watches, diary.ratings, season.season_number));
  const marked = markedEpisodes(season, diary);
  return dated.filter((episode) => episode.air_date <= day).every((episode) => seen.has(episode.episode_number) || marked.includes(episode.episode_number));
}

// Whether on `day` the viewer had seen everything of these seasons that was out.
function wasUpToDate(seasons, day, diary) {
  if (seasons.every((season) => season.air_date > day)) return false;
  const byThen = (rows) => rows.filter((row) => markDay(row, diary.today) <= day);
  const then = { ...diary, watches: byThen(diary.watches), ratings: byThen(diary.ratings) };
  return seasons.every((season) => coversAllOutBy(season, day, then));
}

// How many episodes are unseen for a viewer who was once up to date, in the whole
// show or in one season; 0 if they never were. Takes the diary `showProgress` does.
export function newEpisodes(diary, seasonNumber) {
  const wanted = diary.seasons.filter((season) => season.season_number > 0 && (seasonNumber === undefined || season.season_number === seasonNumber));
  const unseen = wanted.reduce((count, season) => {
    const { watched, total } = seasonProgress(season, diary);
    return count + total - watched;
  }, 0);
  if (unseen === 0) return 0;

  const days = new Set(marksOf(diary).map((row) => markDay(row, diary.today)));
  return [...days].some((day) => wasUpToDate(wanted, day, diary)) ? unseen : 0;
}

// Episodes seen out of those aired, for each season and for the show. Specials
// are extra, as everywhere. `episodeDays` maps a season number to its episodes,
// for the seasons `seasonsToDate` names.
export function showProgress({ seasons, lastEpisode, episodeDays, watches, ratings, today }) {
  const diary = { seasons, lastEpisode, episodeDays, watches, ratings, today };
  const bySeason = new Map(seasons.map((season) => [season.season_number, seasonProgress(season, diary)]));
  const numbered = [...bySeason].filter(([seasonNumber]) => seasonNumber > 0).map(([, progress]) => progress);
  const sum = (key) => numbered.reduce((all, progress) => all + progress[key], 0);
  return { watched: sum("watched"), total: sum("total"), bySeason };
}

// What to log so that everything up to and including episode `upTo` of the show
// counts as seen. `episodes` are the aired ones of that season; returns targets
// for `watchRow`.
export function catchUp({ showId, seasons, episodeDays, episodes, upTo, watches, ratings, today }) {
  const numbered = seasons.filter((season) => season.season_number > 0 && season.episode_count > 0);
  const chosen = numbered.find((season) => season.season_number === upTo.seasonNumber);
  if (!chosen) throw new RangeError(`catchUp: the show has no season ${upTo.seasonNumber}`);

  const { bySeason } = showProgress({ seasons, lastEpisode: null, episodeDays, watches, ratings, today });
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
// The watch_log rows of many parts watched at once: on `day`, or at some unknown
// time when it is null.
export function catchUpRows(profileId, targets, day, today) {
  if (day !== null && !(day && day <= today)) throw new RangeError(`catchUpRows: ${day || "no day"} is not a day up to ${today}`);
  const when = day === null ? { is_undated: true } : { watched_at: day };
  return targets.map((target) => ({ ...watchRow(profileId, target), ...when }));
}
