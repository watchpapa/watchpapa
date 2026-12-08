// What the import can bring back from a watchpapa CSV: movie ratings and movie
// watchlist entries. An export holds more than that, so everything else is passed over.
import { unguardCell } from "./dataExport.js";

const MIN_RATING = 1;
const MAX_RATING = 10;
// Exports from before the Record column held ratings and watchlist entries only.
const IMPORTED_RECORDS = [undefined, "", "rating", "watchlist"];

const isMovieEntry = (row) =>
  IMPORTED_RECORDS.includes(row.Record) && ["", "movie"].includes(row.MediaType ?? "") && row.Name && row.Year;

export function parseWatchpapaCsv(rows) {
  const ratings = [];
  const watchlistItems = [];
  for (const row of rows.filter(isMovieEntry)) {
    const film = { name: unguardCell(row.Name), year: row.Year.slice(0, 4) };
    const rating = parseInt(row.Rating, 10);
    if (rating >= MIN_RATING && rating <= MAX_RATING) {
      ratings.push({ ...film, rating });
    }
    if (row.WatchlistName) {
      const watchlistName = unguardCell(row.WatchlistName);
      watchlistItems.push({ ...film, watchlistName, watched: row.Watched === "true" });
    }
  }
  return { ratings, watchlistItems };
}
