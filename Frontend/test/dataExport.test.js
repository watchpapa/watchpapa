// node --test (npm test). The CSV a person downloads from their account.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../src/lib/csv.js";
import { buildExportCsv, titlesToLookUp } from "../src/lib/dataExport.js";
import { parseWatchpapaCsv } from "../src/lib/watchpapaImport.js";

const movieRating = { record: "rating", media_type: "movie", tmdb_id: "348", rating: 9, day: "2026-01-05" };
const seasonRating = {
  record: "rating",
  media_type: "season",
  tmdb_id: "3624",
  tmdb_show_id: "1399",
  season_number: 2,
  rating: 7,
};
const listedMovie = { record: "watchlist", list_name: "Later", media_type: "movie", tmdb_id: "348", watched: false };
const cards = {
  "movie:348": { title: "Alien", year: 1979 },
  "show:1399": { title: "Game of Thrones", year: 2011 },
};
const exported = (rows) => parseCsv(buildExportCsv(rows, cards));

// Contract: titlesToLookUp(rows) is each movie and show the rows speak of, once; a
// season or episode is looked up by its show.
describe("titlesToLookUp", () => {
  it("asks for each title once, seasons by their show", () => {
    const rows = [movieRating, seasonRating, listedMovie, { record: "account", title: "bio" }];

    assert.deepEqual(titlesToLookUp(rows), [
      { type: "movie", id: 348 },
      { type: "show", id: 1399 },
    ]);
  });

  // A rating history row of a season carries no show.
  it("skips a season whose show is unknown", () => {
    assert.deepEqual(titlesToLookUp([{ record: "rating_history", media_type: "season", tmdb_id: "3624" }]), []);
  });
});

// Contract: buildExportCsv(rows, cards) writes one line per row under the headers of
// the watchpapa CSV, with the title and year of what the row is about.
describe("buildExportCsv", () => {
  it("names a movie", () => {
    const [line] = exported([movieRating]);

    assert.deepEqual(
      [line.Record, line.Date, line.Name, line.Year, line.MediaType, line.TmdbId, line.Rating],
      ["rating", "2026-01-05", "Alien", "1979", "movie", "348", "9"],
    );
  });

  it("names a season by its show and number", () => {
    const [line] = exported([seasonRating]);

    assert.deepEqual([line.Name, line.Season, line.Episode], ["Game of Thrones", "2", ""]);
  });

  it("keeps the text of a row that is not about a title", () => {
    const [line] = exported([{ record: "account", title: "bio", detail: 'Horror,\n"mostly"' }]);

    assert.deepEqual([line.Name, line.Detail], ["bio", 'Horror,\n"mostly"']);
  });

  // A spreadsheet runs a cell that starts like a formula.
  it("does not let a name run as a formula", () => {
    const csv = buildExportCsv([{ record: "blocked", title: "=1+1" }], {});

    assert.ok(csv.includes(",'=1+1,"));
  });
});

// Contract: parseWatchpapaCsv(rows) takes the movie ratings and movie watchlist
// entries of an export, old or new, and nothing else.
describe("importing an export again", () => {
  it("takes the movie rating and the listed movie", () => {
    const { ratings, watchlistItems } = parseWatchpapaCsv(exported([movieRating, listedMovie]));

    assert.deepEqual(ratings, [{ name: "Alien", year: "1979", rating: 9 }]);
    assert.deepEqual(watchlistItems, [{ name: "Alien", year: "1979", watchlistName: "Later", watched: false }]);
  });

  it("leaves shows, seasons and rating history alone", () => {
    const rows = [
      seasonRating,
      { ...listedMovie, media_type: "show", tmdb_id: "1399" },
      { ...movieRating, record: "rating_history" },
      { record: "watch", media_type: "movie", tmdb_id: "348", day: "2026-01-05" },
    ];

    assert.deepEqual(parseWatchpapaCsv(exported(rows)), { ratings: [], watchlistItems: [] });
  });

  it("still reads an export from before the Record column", () => {
    const old = "Date,Name,Year,MediaType,WatchlistName,Rating,Watched\n2026-01-05,Alien,1979,movie,Later,9,true";

    const { ratings, watchlistItems } = parseWatchpapaCsv(parseCsv(old));

    assert.deepEqual([ratings.length, watchlistItems.length], [1, 1]);
  });

  it("gives back a title that was guarded against formulas", () => {
    const rows = parseCsv(buildExportCsv([movieRating], { "movie:348": { title: "-30-", year: 1959 } }));

    assert.equal(parseWatchpapaCsv(rows).ratings[0].name, "-30-");
  });
});
