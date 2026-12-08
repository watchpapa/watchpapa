// node --test (npm test). What the "Continue watching" row offers.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { episodeAfter, episodesAhead, isNewEpisode, nextPlaces, startedShows } from "../src/lib/continueWatching.js";
import { effectiveHomeRowOrder } from "../src/lib/homeRows.js";

const TODAY = "2026-03-20";

const episode = (seasonNumber, episodeNumber, more = {}) => ({
  media_type: "episode",
  tmdb_show_id: 100,
  season_number: seasonNumber,
  episode_number: episodeNumber,
  watched_at: "2026-03-01",
  created_at: "2026-03-01T20:00:00Z",
  ...more,
});

// Contract: startedShows(watches, ratings, stoppedIds) groups the diary by show, the one
// watched most recently first. Movies and stopped shows are left out.
describe("startedShows", () => {
  const ids = (shows) => shows.map((show) => show.showId);

  it("puts the show watched most recently first", () => {
    const watches = [episode(1, 1, { tmdb_show_id: 1, watched_at: "2026-02-01" }), episode(1, 1, { tmdb_show_id: 2 })];

    assert.deepEqual(ids(startedShows(watches, [], new Set())), [2, 1]);
  });

  it("goes by the day watched, not the day it was logged", () => {
    const watches = [
      episode(1, 1, { tmdb_show_id: 1, watched_at: "2020-01-01", created_at: "2026-03-19T10:00:00Z" }),
      episode(1, 1, { tmdb_show_id: 2 }),
    ];

    assert.deepEqual(ids(startedShows(watches, [], new Set())), [2, 1]);
  });

  it("goes by the day logged for a watch without a date", () => {
    const watches = [
      episode(1, 1, { tmdb_show_id: 1 }),
      episode(1, 1, { tmdb_show_id: 2, watched_at: null, is_undated: true, created_at: "2026-03-19T10:00:00Z" }),
    ];

    assert.deepEqual(ids(startedShows(watches, [], new Set())), [2, 1]);
  });

  it("keeps each show's own rows together, whole-show ones included", () => {
    const watches = [episode(1, 1, { tmdb_show_id: 7 }), { media_type: "show", tmdb_id: 7, watched_at: null, created_at: "2026-03-02T00:00:00Z" }];
    const ratings = [{ media_type: "season", tmdb_show_id: 7, season_number: 1, created_at: "2026-03-03T00:00:00Z" }];

    const [show] = startedShows(watches, ratings, new Set());

    assert.deepEqual([show.watches.length, show.ratings.length], [2, 1]);
  });

  it("leaves out movies and stopped shows", () => {
    const watches = [{ media_type: "movie", tmdb_id: 5, watched_at: "2026-03-01" }, episode(1, 1, { tmdb_show_id: 9 })];

    assert.deepEqual(ids(startedShows(watches, [], new Set([9]))), []);
  });
});

const SEASONS = [
  { season_number: 0, episode_count: 3, air_date: "2023-01-01" },
  { season_number: 1, episode_count: 10, air_date: "2024-01-01" },
  { season_number: 2, episode_count: 10, air_date: "2026-02-01" },
];
// Season 2 is airing: five episodes are out.
const LAST = { season_number: 2, episode_number: 5, air_date: "2026-03-15" };

const placesFor = (watches, more = {}) => nextPlaces({ seasons: SEASONS, lastEpisode: LAST, watches, ratings: [], today: TODAY, ...more });

// Contract: nextPlaces(diary) says where the next episode can be, in the order to look:
// after the furthest one seen, never an earlier gap. Caught up gives nowhere.
describe("nextPlaces", () => {
  it("looks after the furthest episode seen", () => {
    assert.deepEqual(placesFor([episode(1, 2), episode(1, 6)])[0], { seasonNumber: 1, after: 6 });
  });

  it("goes on to the next season after a finished one", () => {
    const watches = [{ media_type: "season", season_number: 1, watched_at: "2025-01-01" }];

    assert.deepEqual(placesFor(watches), [{ seasonNumber: 2, after: 0 }]);
  });

  it("offers the next season as well, in case nothing follows in this one", () => {
    assert.deepEqual(placesFor([episode(1, 10)]), [
      { seasonNumber: 1, after: 10 },
      { seasonNumber: 2, after: 0 },
    ]);
  });

  it("starts at the beginning of a show only marked as being watched", () => {
    const watches = [{ media_type: "show", tmdb_id: 100, watched_at: null, created_at: "2026-03-01T00:00:00Z" }];

    assert.deepEqual(placesFor(watches)[0], { seasonNumber: 1, after: 0 });
  });

  it("offers nothing when every episode out has been seen", () => {
    const watches = [{ media_type: "season", season_number: 1, watched_at: "2025-01-01" }, ...[1, 2, 3, 4, 5].map((n) => episode(2, n))];

    assert.deepEqual(placesFor(watches), []);
  });

  it("brings a finished show back when more has come out", () => {
    // Given the whole show marked while season 2 had not begun
    const watches = [{ media_type: "show", tmdb_id: 100, watched_at: "2025-06-01" }];

    assert.deepEqual(placesFor(watches), [{ seasonNumber: 2, after: 0 }]);
  });
});

// Contract: episodeAfter(episodes, after, today) is the first episode already out with a
// higher number, or null.
describe("episodeAfter", () => {
  const episodes = [
    { episode_number: 7, air_date: "2026-03-27" },
    { episode_number: 6, air_date: "2026-03-20" },
    { episode_number: 5, air_date: "2026-03-13" },
  ];

  for (const [what, after, expected] of [
    ["the one that follows", 5, 6],
    ["nothing that is not out yet", 6, undefined],
  ]) {
    it(`is ${what}`, () => {
      assert.equal(episodeAfter(episodes, after, TODAY)?.episode_number, expected);
    });
  }

  it("is nothing for an episode without a day", () => {
    assert.equal(episodeAfter([{ episode_number: 1, air_date: null }], 0, TODAY), null);
  });
});

// Contract: episodesAhead(diary, place, episodes) counts what is out from where you are:
// the rest of that season and the seasons after it, not what you skipped before.
describe("episodesAhead", () => {
  const seasonList = (count) => Array.from({ length: count }, (_, i) => ({ episode_number: i + 1, air_date: "2026-01-01" }));
  const diary = (watches) => ({ seasons: SEASONS, lastEpisode: LAST, watches, ratings: [], today: TODAY });

  it("counts the rest of this season and the next", () => {
    assert.equal(episodesAhead(diary([episode(1, 6)]), { seasonNumber: 1, after: 6 }, seasonList(10)), 4 + 5);
  });

  it("leaves out the episodes skipped to get here", () => {
    assert.equal(episodesAhead(diary([episode(2, 4)]), { seasonNumber: 2, after: 4 }, seasonList(5)), 1);
  });
});

// Contract: an episode is new for a week after it comes out.
describe("isNewEpisode", () => {
  for (const [airDate, expected] of [
    ["2026-03-20", true],
    ["2026-03-13", true],
    ["2026-03-12", false],
  ]) {
    it(`is ${expected} for one of ${airDate}`, () => {
      assert.equal(isNewEpisode({ air_date: airDate }, TODAY), expected);
    });
  }
});

// Contract: a saved home order from before the row existed gets it first, not last.
describe("home rows", () => {
  it("puts Continue watching first for an order saved without it", () => {
    assert.deepEqual(effectiveHomeRowOrder(["shows", "popular"]).slice(0, 3), ["continueWatching", "shows", "popular"]);
  });

  it("leaves it where the viewer put it", () => {
    assert.deepEqual(effectiveHomeRowOrder(["shows", "continueWatching"]).slice(0, 2), ["shows", "continueWatching"]);
  });
});
