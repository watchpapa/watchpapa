// Run: npm test
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isEpisodeOut, isMovieOut, isSeasonOut, isShowOut } from "../src/lib/released.js";

const TODAY = "2026-12-08";

// Contract: isMovieOut / isShowOut / isSeasonOut / isEpisodeOut(title, ..., today)
// say whether there is anything to have watched, which is what may be rated or
// logged. A day that has arrived says yes and one still ahead says no. With no day
// at all it is not out, unless TMDB calls the movie released, or the show is known
// to have aired that far.
describe("isMovieOut", () => {
  for (const [name, movie, expected] of [
    ["released before today", { release_date: "2021-09-29" }, true],
    ["released today", { release_date: TODAY }, true],
    ["dated tomorrow", { release_date: "2026-12-09", status: "Post Production" }, false],
    ["with no date, announced", { release_date: null, status: "Planned" }, false],
    ["with no date and no status", {}, false],
    ["with an empty date", { release_date: "" }, false],
    ["with no date that TMDB calls released", { status: "Released" }, true],
  ]) {
    it(`answers ${expected} for a movie ${name}`, () => {
      assert.equal(isMovieOut(movie, TODAY), expected);
    });
  }
});

describe("isShowOut", () => {
  for (const [name, show, expected] of [
    ["first aired before today", { first_air_date: "2008-01-20" }, true],
    ["starting later", { first_air_date: "2027-03-01" }, false],
    ["with no date", { first_air_date: null, status: "In Production" }, false],
    ["with no first date but an aired episode", { last_episode_to_air: { season_number: 1, episode_number: 2 } }, true],
  ]) {
    it(`answers ${expected} for a show ${name}`, () => {
      assert.equal(isShowOut(show, TODAY), expected);
    });
  }
});

const SHOW = { last_episode_to_air: { season_number: 3, episode_number: 4 } };

describe("isSeasonOut", () => {
  for (const [name, season, expected] of [
    ["that has started", { season_number: 2, air_date: "2020-01-01" }, true],
    ["starting later", { season_number: 4, air_date: "2027-01-01" }, false],
    ["announced with no date", { season_number: 4, air_date: null }, false],
    ["with no date but before the newest episode", { season_number: 2 }, true],
  ]) {
    it(`answers ${expected} for a season ${name}`, () => {
      assert.equal(isSeasonOut(season, SHOW, TODAY), expected);
    });
  }
});

describe("isEpisodeOut", () => {
  for (const [name, episode, expected] of [
    ["that aired", { season_number: 3, episode_number: 4, air_date: "2026-12-01" }, true],
    ["airing later", { season_number: 3, episode_number: 5, air_date: "2026-12-09" }, false],
    ["with no date after the newest one", { season_number: 3, episode_number: 5 }, false],
    ["with no date before the newest one", { season_number: 3, episode_number: 2 }, true],
    ["with no date of an earlier season", { season_number: 1, episode_number: 9 }, true],
  ]) {
    it(`answers ${expected} for an episode ${name}`, () => {
      assert.equal(isEpisodeOut(episode, SHOW, TODAY), expected);
    });
  }

  it("answers false with no date and nothing aired", () => {
    assert.equal(isEpisodeOut({ season_number: 1, episode_number: 1 }, {}, TODAY), false);
  });
});
