// node --test (npm test). What the Top 100 page says about each title and the total.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { posterGrid, topEntries, topProgress } from "../src/lib/topList.js";

const titles = (count) => Array.from({ length: count }, (_, i) => ({ id: i + 1, title: `Title ${i + 1}` }));
const noDiary = { ratings: [], watches: [], completedShows: new Map() };
const watch = (id, tmdbId, watchedAt, more = {}) => ({ id, tmdb_id: tmdbId, watched_at: watchedAt, started_at: null, is_undated: false, ...more });
const first = (diary) => topEntries(titles(1), { ...noDiary, ...diary })[0];

// Contract: topEntries(titles, diary) puts a rank and the viewer's own record on
// each title. A title is seen once it is rated, has a finished or undated watch,
// or is a show whose parts add up. A watch that is only started is not.
describe("topEntries", () => {
  it("numbers the titles from one", () => {
    assert.deepEqual(topEntries(titles(3), noDiary).map((entry) => entry.rank), [1, 2, 3]);
  });

  for (const [name, diary, isSeen] of [
    ["nothing", {}, false],
    ["a rating", { ratings: [{ tmdb_id: 1, value: 7, created_at: "2026-11-03T12:00:00Z" }] }, true],
    ["a watch", { watches: [watch(1, 1, "2026-11-05")] }, true],
    ["an undated watch", { watches: [watch(1, 1, null, { is_undated: true })] }, true],
    ["a started watch", { watches: [watch(1, 1, null, { started_at: "2026-11-01" })] }, false],
    ["a show completed by its parts", { completedShows: new Map([[1, null]]) }, true],
    ["somebody else's title", { watches: [watch(1, 99, "2026-11-05")] }, false],
  ]) {
    it(`knows whether ${name} makes a title seen`, () => {
      assert.equal(first(diary).isSeen, isSeen);
    });
  }

  it("gives the rating and the day it was last changed", () => {
    const ratings = [{ tmdb_id: 1, value: 9, created_at: "2026-01-02T12:00:00", updated_at: "2026-11-03T12:00:00" }];

    const { rating, ratedOn } = first({ ratings });

    assert.deepEqual([rating, ratedOn], [9, "2026-11-03"]);
  });

  it("gives the latest day watched and how many watches there are", () => {
    const watches = [watch(1, 1, "2025-03-01"), watch(2, 1, "2026-11-05"), watch(3, 1, null, { is_undated: true })];

    const { watchedOn, watchCount, undatedId } = first({ watches });

    assert.deepEqual([watchedOn, watchCount, undatedId], ["2026-11-05", 3, 3]);
  });

  it("dates a show completed by its parts with the day the last one was watched", () => {
    assert.equal(first({ completedShows: new Map([[1, "2026-10-09"]]) }).watchedOn, "2026-10-09");
  });

  it("says since when a title is being watched", () => {
    assert.equal(first({ watches: [watch(1, 1, null, { started_at: "2026-11-01" })] }).watchingSince, "2026-11-01");
  });

  // Undo is offered only where it takes back everything that marks the title seen.
  for (const [name, diary, canUndo] of [
    ["only an undated watch", { watches: [watch(1, 1, null, { is_undated: true })] }, true],
    ["a dated watch too", { watches: [watch(1, 1, null, { is_undated: true }), watch(2, 1, "2026-11-05")] }, false],
    ["a rating too", { watches: [watch(1, 1, null, { is_undated: true })], ratings: [{ tmdb_id: 1, value: 5, created_at: "2026-11-03T12:00:00" }] }, false],
  ]) {
    it(`knows whether a title with ${name} can be unmarked`, () => {
      assert.equal(first(diary).canUndo, canUndo);
    });
  }
});

// Contract: topProgress(entries) counts the seen ones, names the milestones of
// 25, 50, 75 and 100 reached and the next one, and the best title not seen yet.
describe("topProgress", () => {
  const seenFirst = (count) => topEntries(titles(100), { ...noDiary, completedShows: new Map(titles(count).map((t) => [t.id, null])) });

  for (const [seen, reached, next, toNext] of [
    [0, [], 25, 25],
    [25, [25], 50, 25],
    [37, [25], 50, 13],
    [100, [25, 50, 75, 100], null, 0],
  ]) {
    it(`places ${seen} seen among the milestones`, () => {
      const progress = topProgress(seenFirst(seen));

      assert.deepEqual([progress.seen, progress.reached, progress.next, progress.toNext], [seen, reached, next, toNext]);
    });
  }

  it("suggests the highest ranked title not seen", () => {
    assert.equal(topProgress(seenFirst(3)).nextUnseen.rank, 4);
    assert.equal(topProgress(seenFirst(100)).nextUnseen, null);
  });
});

// Contract: posterGrid(count, columns, width, gap) places `count` poster shapes
// (2:3) in rows across `width`.
describe("posterGrid", () => {
  it("fills the width and wraps", () => {
    const { cells, height } = posterGrid(5, 4, 430, 10);

    assert.deepEqual(cells[0], { x: 0, y: 0, width: 100, height: 150 });
    assert.deepEqual(cells[3], { x: 330, y: 0, width: 100, height: 150 });
    assert.deepEqual(cells[4], { x: 0, y: 160, width: 100, height: 150 });
    assert.equal(height, 310);
  });
});
