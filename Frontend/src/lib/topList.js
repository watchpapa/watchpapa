// The rules of the Top 100 page: the viewer's record of each title and the total.
import { localDay } from "./watchActivity.js";

const MILESTONES = [25, 50, 75, 100];
const POSTER_HEIGHT_PER_WIDTH = 1.5;

function recordOf(tmdbId, { ratings, watches, completedShows }) {
  const rating = ratings.find((row) => Number(row.tmdb_id) === tmdbId) ?? null;
  const own = watches.filter((row) => Number(row.tmdb_id) === tmdbId);
  const finished = own.filter((row) => row.watched_at || row.is_undated);
  const isCompletedByParts = completedShows.has(tmdbId);
  // A show completed by its parts was watched on the day the last one was.
  const days = [...finished.map((row) => row.watched_at), completedShows.get(tmdbId)].filter(Boolean).sort();
  const undatedId = finished.find((row) => row.is_undated)?.id ?? null;
  return {
    rating: rating?.value ?? null,
    ratedOn: rating ? localDay(rating.updated_at ?? rating.created_at) : null,
    watchCount: finished.length,
    watchedOn: days.at(-1) ?? null,
    watchingSince: own.find((row) => !row.watched_at && !row.is_undated)?.started_at ?? null,
    undatedId,
    isCompletedByParts,
    isSeen: Boolean(rating) || finished.length > 0 || isCompletedByParts,
    canUndo: undatedId !== null && finished.length === 1 && !rating && !isCompletedByParts,
  };
}

export const topEntries = (titles, diary) =>
  titles.map((title, index) => ({ title, rank: index + 1, ...recordOf(title.id, diary) }));

export function topProgress(entries) {
  const seen = entries.filter((entry) => entry.isSeen).length;
  const next = MILESTONES.find((milestone) => milestone > seen) ?? null;
  return {
    seen,
    reached: MILESTONES.filter((milestone) => milestone <= seen),
    next,
    toNext: next === null ? 0 : next - seen,
    nextUnseen: entries.find((entry) => !entry.isSeen) ?? null,
  };
}

// Where the posters of the share card go.
export function posterGrid(count, columns, width, gap) {
  const cellWidth = (width - gap * (columns - 1)) / columns;
  const cellHeight = cellWidth * POSTER_HEIGHT_PER_WIDTH;
  const cells = Array.from({ length: count }, (_, i) => ({
    x: (i % columns) * (cellWidth + gap),
    y: Math.floor(i / columns) * (cellHeight + gap),
    width: cellWidth,
    height: cellHeight,
  }));
  const rows = Math.ceil(count / columns);
  return { cells, height: rows * cellHeight + (rows - 1) * gap };
}
