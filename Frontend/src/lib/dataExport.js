// The watchpapa CSV: the rows of GET /api/import/export with a title and year added.
import { csvLine } from "./csv.js";

const COLUMNS = [
  "Record",
  "Date",
  "Name",
  "Year",
  "MediaType",
  "TmdbId",
  "Season",
  "Episode",
  "WatchlistName",
  "Rating",
  "Watched",
  "StartedOn",
  "Detail",
];

// A spreadsheet runs a cell that starts like a formula; a leading quote stops that.
const FORMULA_START = /^[=+\-@\t\r]/;

const guardCell = (value) => (typeof value === "string" && FORMULA_START.test(value) ? `'${value}` : value);

export const unguardCell = (value) =>
  value.startsWith("'") && FORMULA_START.test(value.slice(1)) ? value.slice(1) : value;

// What the title of a row is looked up as, or null for a row about no known title.
// A season or episode has no card of its own here: its show's name says what it is.
function titleOf(row) {
  const isPartOfShow = row.media_type === "season" || row.media_type === "episode";
  const type = isPartOfShow ? "show" : row.media_type;
  const id = Number(isPartOfShow ? row.tmdb_show_id : row.tmdb_id);
  return type && id ? { type, id } : null;
}

const keyOf = (title) => (title ? `${title.type}:${title.id}` : null);

export function titlesToLookUp(rows) {
  const titles = new Map(rows.map(titleOf).filter(Boolean).map((title) => [keyOf(title), title]));
  return [...titles.values()];
}

function toLine(row, card) {
  return [
    row.record,
    row.day,
    card?.title ?? row.title,
    card?.year,
    row.media_type,
    row.tmdb_id,
    row.season_number,
    row.episode_number,
    row.list_name,
    row.rating,
    row.watched,
    row.started_on,
    row.detail,
  ];
}

export function buildExportCsv(rows, cards) {
  const lines = rows.map((row) => csvLine(toLine(row, cards[keyOf(titleOf(row))]).map(guardCell)));
  return [csvLine(COLUMNS), ...lines].join("\n");
}
