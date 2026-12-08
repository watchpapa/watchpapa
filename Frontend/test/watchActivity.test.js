// node --test (npm test). Pure rules of the profile's recent activity and watch figures.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { activityLabel, countByMonth, mergeActivity, watchStats } from "../src/lib/watchActivity.js";

// A moment given on the viewer's own clock, so the tests hold in every time zone.
const localInstant = (year, month, day, hour = 12) => new Date(year, month - 1, day, hour).toISOString();

const rating = (tmdbId, createdAt, value = 7, mediaType = "movie") => ({ id: tmdbId, media_type: mediaType, tmdb_id: tmdbId, value, created_at: createdAt });
const watch = (tmdbId, watchedAt, mediaType = "movie", id = tmdbId) => ({ id, media_type: mediaType, tmdb_id: tmdbId, watched_at: watchedAt });

// Contract: mergeActivity(ratings, watches) lists what happened, newest day first.
// A rating and any watches of one title on one day are a single entry.
describe("mergeActivity", () => {
  it("makes one entry of a watch and a rating of the same title on the same day", () => {
    // Given a film watched and rated on 8 November
    const entries = mergeActivity([rating(603, localInstant(2026, 11, 8, 23), 9)], [watch(603, "2026-11-08")]);

    // Then there is one entry carrying both
    assert.equal(entries.length, 1);
    assert.deepEqual([entries[0].date, entries[0].value, entries[0].watchCount], ["2026-11-08", 9, 1]);
  });

  it("keeps a watch and a rating on different days apart, newest first", () => {
    const entries = mergeActivity([rating(603, localInstant(2026, 11, 2))], [watch(603, "2026-11-08")]);

    assert.deepEqual(entries.map((e) => [e.date, e.value, e.watchCount]), [
      ["2026-11-08", null, 1],
      ["2026-11-02", 7, 0],
    ]);
  });

  it("counts several watches of one title on one day", () => {
    const entries = mergeActivity([], [watch(603, "2026-11-08", "movie", 1), watch(603, "2026-11-08", "movie", 2)]);

    assert.deepEqual(entries.map((e) => e.watchCount), [2]);
  });

  it("does not confuse a movie and a show with the same number", () => {
    const entries = mergeActivity([], [watch(1, "2026-11-08", "movie"), watch(1, "2026-11-08", "show")]);

    assert.equal(entries.length, 2);
  });

  it("keeps two episodes of one show rated on the same day apart", () => {
    const episode = (tmdbId, number) => ({ ...rating(tmdbId, localInstant(2026, 11, 8), 7, "episode"), tmdb_show_id: 456, season_number: 1, episode_number: number });

    assert.equal(mergeActivity([episode(10, 1), episode(11, 2)], []).length, 2);
  });
});

// Contract: activityLabel(entry) says in words what the entry records.
describe("activityLabel", () => {
  for (const [value, watchCount, label] of [
    [7, 0, "Rated"],
    [null, 1, "Watched"],
    [7, 1, "Watched and rated"],
    [null, 3, "Watched 3 times"],
    [7, 2, "Watched 2 times and rated"],
  ]) {
    it(`says "${label}"`, () => {
      assert.equal(activityLabel({ value, watchCount }), label);
    });
  }
});

// Contract: watchStats(watches, today) counts a watch diary. `today` is "YYYY-MM-DD".
// A rewatch is any watch of a title after its first. `byMonth` is the twelve months
// ending with today's, empty ones included. An unreadable `today` throws a RangeError.
describe("watchStats", () => {
  const diary = [
    watch(603, "2026-12-01", "movie", 1),
    watch(603, "2026-03-15", "movie", 2),
    watch(456, "2026-12-07", "show", 3),
    watch(11, "2025-12-31", "movie", 4),
    watch(12, "2024-06-01", "movie", 5),
  ];

  it("counts watches, titles and rewatches", () => {
    const stats = watchStats(diary, "2026-12-08");

    assert.deepEqual([stats.total, stats.movieCount, stats.showCount, stats.rewatchCount], [5, 3, 1, 1]);
  });

  it("counts this month and this year", () => {
    const stats = watchStats(diary, "2026-12-08");

    assert.deepEqual([stats.thisMonth, stats.thisYear], [2, 3]);
  });

  it("gives twelve months ending with the current one", () => {
    const { byMonth } = watchStats(diary, "2026-12-08");

    assert.equal(byMonth.length, 12);
    assert.deepEqual(byMonth[0], { month: "2026-01", count: 0 });
    assert.deepEqual(byMonth[2], { month: "2026-03", count: 1 });
    assert.deepEqual(byMonth[11], { month: "2026-12", count: 2 });
  });

  it("reaches back into the year before", () => {
    const { byMonth } = watchStats(diary, "2026-01-05");

    assert.equal(byMonth[0].month, "2025-02");
    assert.deepEqual(byMonth[10], { month: "2025-12", count: 1 });
  });

  it("refuses a date it cannot read", () => {
    assert.throws(() => watchStats([], "8.12.2026"), RangeError);
  });
});

// Contract: countByMonth(days, today) counts "YYYY-MM-DD" days in each of the twelve
// calendar months ending with today's. Older days are left out, empty months stay.
describe("countByMonth", () => {
  it("drops a day from before the twelve months", () => {
    const months = countByMonth(["2025-12-31", "2026-01-01"], "2026-12-08");

    assert.equal(months.reduce((sum, m) => sum + m.count, 0), 1);
  });

  it("keeps the months with nothing in them", () => {
    const months = countByMonth(["2026-12-01", "2026-12-02"], "2026-12-08");

    assert.deepEqual(months.map((m) => m.count), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
  });

  it("refuses a date it cannot read", () => {
    assert.throws(() => countByMonth([], "today"), RangeError);
  });
});
