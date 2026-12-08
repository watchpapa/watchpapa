// node --test (npm test). What a watch row holds, which dates are allowed and
// when logged parts make a season or a show watched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { completesShow, rangeProblem, seasonFromEpisodes, showFromSeasons, watchRow, catchUp, showProgress, seasonsToDate, newEpisodes, catchUpRows } from "../src/lib/watchProgress.js";

const episode = (season, number, day) => ({ media_type: "episode", season_number: season, episode_number: number, watched_at: day });
const season = (number, startedAt, watchedAt) => ({ media_type: "season", season_number: number, started_at: startedAt, watched_at: watchedAt });
const TODAY = "2026-12-08";
const SEASONS = [
  { season_number: 0, episode_count: 5 },
  { season_number: 1, episode_count: 2 },
  { season_number: 2, episode_count: 1 },
];

// Contract: watchRow(profileId, target) is the watch_log row of a title. Only a
// season or an episode names its show and numbers.
describe("watchRow", () => {
  it("holds only the title for a movie or a show", () => {
    assert.deepEqual(watchRow("me", { mediaType: "show", tmdbId: 1399, seasonNumber: 1 }), { profile_id: "me", media_type: "show", tmdb_id: 1399 });
  });

  it("names the show and numbers of an episode", () => {
    const row = watchRow("me", { mediaType: "episode", tmdbId: 63056, showId: 1399, seasonNumber: 1, episodeNumber: 2 });

    assert.deepEqual(row, { profile_id: "me", media_type: "episode", tmdb_id: 63056, tmdb_show_id: 1399, season_number: 1, episode_number: 2 });
  });

  it("names the show and number of a season, without an episode number", () => {
    const row = watchRow("me", { mediaType: "season", tmdbId: 3624, showId: 1399, seasonNumber: 0 });

    assert.deepEqual(row, { profile_id: "me", media_type: "season", tmdb_id: 3624, tmdb_show_id: 1399, season_number: 0 });
  });
});

// Contract: rangeProblem(startedAt, finishedAt, today) says why a show or season
// watch cannot be saved, or null. Either day may be empty, not both.
describe("rangeProblem", () => {
  for (const [name, startedAt, finishedAt, expected] of [
    ["a start only", "2026-11-01", "", null],
    ["an end only", "", "2026-11-10", null],
    ["one day", "2026-11-10", "2026-11-10", null],
    ["no days", "", "", "Choose a start day, a finish day or both."],
    ["a start after the finish", "2026-11-11", "2026-11-10", "The start is after the finish."],
    ["a start in the future", "2026-12-09", "", "A watch cannot be in the future."],
    ["a finish in the future", "2026-11-01", "2026-12-09", "A watch cannot be in the future."],
  ]) {
    it(`answers for ${name}`, () => {
      assert.equal(rangeProblem(startedAt, finishedAt, "2026-12-08"), expected);
    });
  }
});

// Contract: seasonFromEpisodes(parts, season) gives { from, to } once as many
// different episodes are logged as the season has: `from` is the first day, `to`
// the day the last missing episode was first watched. Otherwise null.
describe("seasonFromEpisodes", () => {
  const first = { season_number: 1, episode_count: 2 };

  it("dates a season by the days that completed it, whatever was rewatched later", () => {
    const parts = [episode(1, 1, "2026-11-01"), episode(1, 2, "2026-11-04"), episode(1, 1, "2026-12-01")];

    assert.deepEqual(seasonFromEpisodes(parts, first), { from: "2026-11-01", to: "2026-11-04" });
  });

  for (const [name, parts] of [
    ["an episode is missing", [episode(1, 1, "2026-11-01"), episode(1, 1, "2026-11-02")]],
    ["the episodes are of another season", [episode(2, 1, "2026-11-01"), episode(2, 2, "2026-11-02")]],
  ]) {
    it(`gives nothing when ${name}`, () => {
      assert.equal(seasonFromEpisodes(parts, first), null);
    });
  }

  it("gives nothing for a season with no episodes yet", () => {
    assert.equal(seasonFromEpisodes([], { season_number: 3, episode_count: 0 }), null);
  });
});

// Contract: showFromSeasons(parts, seasons) gives { from, to } once every numbered
// season with episodes is watched, as a season or episode by episode. Specials
// (season 0), seasons without episodes and seasons that start after `today` do not
// count.
describe("showFromSeasons", () => {
  it("combines a season logged as a whole with one logged by episode", () => {
    const parts = [season(1, "2026-10-01", "2026-10-20"), episode(2, 1, "2026-11-04")];

    assert.deepEqual(showFromSeasons(parts, SEASONS, TODAY), { from: "2026-10-01", to: "2026-11-04" });
  });

  it("takes the first watch of a season logged twice", () => {
    const parts = [season(1, null, "2026-12-01"), season(1, null, "2026-10-20"), season(2, null, "2026-10-25")];

    assert.deepEqual(showFromSeasons(parts, SEASONS, TODAY), { from: "2026-10-20", to: "2026-10-25" });
  });

  for (const [name, parts] of [
    ["a season is missing", [season(1, null, "2026-10-20")]],
    ["a season is only started", [season(1, null, "2026-10-20"), season(2, "2026-11-01", null)]],
  ]) {
    it(`gives nothing when ${name}`, () => {
      assert.equal(showFromSeasons(parts, SEASONS, TODAY), null);
    });
  }

  it("does not wait for a season that has only been announced", () => {
    const seasons = [...SEASONS, { season_number: 3, episode_count: 8, air_date: "2027-03-01" }];
    const parts = [season(1, null, "2026-10-20"), season(2, null, "2026-10-25")];

    assert.deepEqual(showFromSeasons(parts, seasons, TODAY), { from: "2026-10-20", to: "2026-10-25" });
  });

  it("gives nothing for a show with only specials", () => {
    assert.equal(showFromSeasons([season(0, null, "2026-10-20")], [{ season_number: 0, episode_count: 5 }], TODAY), null);
  });
});

// Contract: completesShow(parts, seasons, logged) says whether the newest watch of
// the season or episode `logged` is what made the show watched. Rows with a higher
// id are newer.
describe("completesShow", () => {
  const row = (id, part) => ({ id, ...part });
  const firstSeason = row(1, season(1, null, "2026-10-20"));
  const logged = { mediaType: "episode", seasonNumber: 2, episodeNumber: 1 };

  it("is true for the watch that fills the last gap", () => {
    assert.equal(completesShow([firstSeason, row(2, episode(2, 1, "2026-11-04"))], SEASONS, logged, TODAY), true);
  });

  it("is false for a rewatch of a show that was already watched", () => {
    const parts = [firstSeason, row(2, episode(2, 1, "2026-11-04")), row(3, episode(2, 1, "2026-12-01"))];

    assert.equal(completesShow(parts, SEASONS, logged, TODAY), false);
  });

  it("is false while a season is still missing", () => {
    assert.equal(completesShow([row(2, episode(2, 1, "2026-11-04"))], SEASONS, logged, TODAY), false);
  });

  it("counts a season logged as a whole", () => {
    const parts = [row(1, season(2, null, "2026-10-01")), row(2, season(1, null, "2026-10-20"))];

    assert.equal(completesShow(parts, SEASONS, { mediaType: "season", seasonNumber: 1 }, TODAY), true);
  });
});

// "Watched, I don't remember when": such a part counts, but a whole that needs it
// has no dates.
describe("parts with no date", () => {
  const undatedEpisode = (number) => ({ ...episode(1, number, null), is_undated: true });
  const first = { season_number: 1, episode_count: 2 };
  const NO_DATES = { from: null, to: null };

  it("completes a season, without saying when", () => {
    assert.deepEqual(seasonFromEpisodes([episode(1, 1, "2026-11-01"), undatedEpisode(2)], first), NO_DATES);
  });

  it("keeps the day of an episode that also has a dated watch", () => {
    const parts = [undatedEpisode(1), episode(1, 1, "2026-11-01"), episode(1, 2, "2026-11-02")];

    assert.deepEqual(seasonFromEpisodes(parts, first), { from: "2026-11-01", to: "2026-11-02" });
  });

  it("completes a show with a season watched at no known time", () => {
    const parts = [{ ...season(1, null, null), is_undated: true }, season(2, null, "2026-10-25")];

    assert.deepEqual(showFromSeasons(parts, SEASONS, TODAY), NO_DATES);
  });
});

// Contract: showProgress({seasons, lastEpisode, watches, ratings, today}) counts
// the aired episodes seen, per season and for the show without its specials. An
// episode is seen once logged or rated; a season once it is; the whole show once
// it is, for the seasons that had started by that day.
describe("showProgress", () => {
  const seasons = [
    { season_number: 0, episode_count: 3, air_date: "2019-12-01" },
    { season_number: 1, episode_count: 10, air_date: "2020-01-01" },
    { season_number: 2, episode_count: 8, air_date: "2026-01-01" },
  ];
  const episode = (seasonNumber, episodeNumber, more = {}) => ({ media_type: "episode", season_number: seasonNumber, episode_number: episodeNumber, watched_at: "2026-02-01", is_undated: false, ...more });
  const season = (seasonNumber, more = {}) => ({ media_type: "season", season_number: seasonNumber, watched_at: "2026-02-01", is_undated: false, ...more });
  const show = (more) => ({ media_type: "show", watched_at: null, is_undated: false, ...more });
  const progress = (more = {}) => showProgress({ seasons, lastEpisode: null, watches: [], ratings: [], today: "2026-12-08", ...more });
  const counts = (more) => {
    const { watched, total } = progress(more);
    return [watched, total];
  };

  for (const [name, more, expected] of [
    ["nothing", {}, [0, 18]],
    ["two episodes, one of them twice", { watches: [episode(1, 1), episode(1, 1), episode(1, 2)] }, [2, 18]],
    ["a season", { watches: [season(1)] }, [10, 18]],
    ["an undated season", { watches: [season(1, { watched_at: null, is_undated: true })] }, [10, 18]],
    ["a season still being watched", { watches: [season(1, { watched_at: null })] }, [0, 18]],
    ["a rated season and a rated episode", { ratings: [{ media_type: "season", season_number: 1 }, { media_type: "episode", season_number: 2, episode_number: 1 }] }, [11, 18]],
    ["the show, before the second season", { watches: [show({ watched_at: "2021-05-01" })] }, [10, 18]],
    ["the show, at an unknown time", { watches: [show({ is_undated: true, created_at: "2026-11-03T12:00:00" })] }, [18, 18]],
    ["the show, at an unknown time saved before the second season", { watches: [show({ is_undated: true, created_at: "2025-06-01T12:00:00" })] }, [10, 18]],
    ["a rated show", { ratings: [{ media_type: "show", created_at: "2026-11-03T12:00:00" }] }, [18, 18]],
    ["a rated show still being watched", { watches: [show({ started_at: "2026-11-01" })], ratings: [{ media_type: "show", created_at: "2026-11-03T12:00:00" }] }, [0, 18]],
    ["a special", { watches: [episode(0, 1)] }, [0, 18]],
  ]) {
    it(`counts ${name}`, () => {
      assert.deepEqual(counts(more), expected);
    });
  }

  it("leaves out what has not aired yet", () => {
    assert.deepEqual(counts({ lastEpisode: { season_number: 2, episode_number: 3 } }), [0, 13]);
  });

  it("leaves out a season that has not started", () => {
    assert.deepEqual(counts({ today: "2025-06-01" }), [0, 10]);
  });

  it("counts an episode logged before TMDB says it aired", () => {
    assert.deepEqual(counts({ lastEpisode: { season_number: 1, episode_number: 10 }, watches: [episode(2, 1)] }), [1, 11]);
  });

  it("gives each season its own count, specials included", () => {
    const { bySeason } = progress({ watches: [episode(0, 1), episode(1, 4)] });

    assert.deepEqual(
      [bySeason.get(0), bySeason.get(1), bySeason.get(2)],
      [{ watched: 1, total: 3 }, { watched: 1, total: 10 }, { watched: 0, total: 8 }],
    );
  });
});

// A mark on a whole season or show stands for the episodes that were out on its
// day. Season 2 here airs weekly from 2026-01-01, so three episodes by 01-16.
describe("a mark made while a season was still airing", () => {
  const seasons = [
    { season_number: 1, episode_count: 10, air_date: "2020-01-01" },
    { season_number: 2, episode_count: 8, air_date: "2026-01-01" },
  ];
  const weekly = ["01-01", "01-08", "01-15", "01-22", "01-29", "02-05", "02-12", "02-19"];
  const episodeDays = new Map([[2, weekly.map((day, index) => ({ episode_number: index + 1, air_date: `2026-${day}` }))]]);
  const lastEpisode = { season_number: 2, episode_number: 8, air_date: "2026-02-19" };
  const mark = (media_type, more) => ({ media_type, season_number: media_type === "season" ? 2 : null, watched_at: "2026-01-16", is_undated: false, ...more });
  const secondSeason = (more) => showProgress({ seasons, lastEpisode, episodeDays, watches: [], ratings: [], today: "2026-12-08", ...more }).bySeason.get(2);

  for (const [name, more] of [
    ["a show watch", { watches: [mark("show")] }],
    ["a season watch", { watches: [mark("season")] }],
    ["a season rating", { ratings: [mark("season", { watched_at: undefined, created_at: "2026-01-16T12:00:00" })] }],
  ]) {
    it(`leaves the later episodes unseen after ${name}`, () => {
      assert.deepEqual(secondSeason(more), { watched: 3, total: 8 });
    });
  }

  it("adds the episodes logged one by one afterwards", () => {
    const later = { media_type: "episode", season_number: 2, episode_number: 4, watched_at: "2026-01-23", is_undated: false };

    assert.deepEqual(secondSeason({ watches: [mark("season"), later] }), { watched: 4, total: 8 });
  });

  it("takes a season watch dated before the season aired at its word", () => {
    assert.deepEqual(secondSeason({ watches: [mark("season", { watched_at: "2025-05-01" })] }), { watched: 8, total: 8 });
  });
});

// Contract: seasonsToDate(...) names the seasons whose episode air days are needed
// to know what a mark stands for: those with a mark that may be older than some of
// their episodes.
describe("seasonsToDate", () => {
  const seasons = [
    { season_number: 1, episode_count: 10, air_date: "2020-01-01" },
    { season_number: 2, episode_count: 8, air_date: "2026-01-01" },
  ];
  const lastEpisode = { season_number: 2, episode_number: 8, air_date: "2026-02-19" };
  const showWatch = (day) => ({ media_type: "show", watched_at: day, is_undated: false });
  const needed = (watches) => seasonsToDate({ seasons, lastEpisode, watches, ratings: [], today: "2026-12-08" });

  for (const [name, watches, expected] of [
    ["nothing marked", [], []],
    ["a mark after the newest episode", [showWatch("2026-03-01")], []],
    ["a mark during the second season", [showWatch("2026-01-16")], [2]],
    ["a mark between the two seasons", [showWatch("2021-05-01")], [1]],
    ["episodes of the furthest season logged one by one", [{ media_type: "episode", season_number: 2, episode_number: 3, watched_at: "2026-01-16" }], [2]],
    ["an episode of an earlier season than the furthest", [{ media_type: "episode", season_number: 1, episode_number: 3, watched_at: "2021-05-01" }, { media_type: "season", season_number: 2, watched_at: "2026-03-01" }], []],
  ]) {
    it(`answers for ${name}`, () => {
      assert.deepEqual(needed(watches), expected);
    });
  }
});

// Contract: newEpisodes(diary, seasonNumber?) counts the episodes that came out
// since the viewer was up to date, in the show or in one season, and are still
// unseen. It is 0 for a viewer who never was: on every day they marked something,
// something already out was left. Starting on the new ones does not change that,
// and specials never count.
describe("newEpisodes", () => {
  const seasons = [
    { season_number: 0, episode_count: 3, air_date: "2019-12-01" },
    { season_number: 1, episode_count: 10, air_date: "2020-01-01" },
    { season_number: 2, episode_count: 8, air_date: "2026-01-01" },
  ];
  const weekly = ["01-01", "01-08", "01-15", "01-22", "01-29", "02-05", "02-12", "02-19"];
  const episodeDays = new Map([[2, weekly.map((day, index) => ({ episode_number: index + 1, air_date: `2026-${day}` }))]]);
  const lastEpisode = { season_number: 2, episode_number: 8, air_date: "2026-02-19" };
  const watch = (media_type, watched_at, more) => ({ media_type, season_number: null, watched_at, is_undated: false, ...more });
  const season = (number, day) => watch("season", day, { season_number: number });
  const episodes = (day, ...numbers) => numbers.map((number) => watch("episode", day, { season_number: 2, episode_number: number }));
  const count = (watches, more, seasonNumber) =>
    newEpisodes({ seasons, lastEpisode, episodeDays, watches, ratings: [], today: "2026-12-08", ...more }, seasonNumber);

  for (const [name, watches, expected] of [
    ["nothing watched", [], 0],
    ["everything watched", [watch("show", "2026-03-01")], 0],
    ["the show, before the second season", [watch("show", "2021-05-01")], 8],
    ["every season there was", [season(1, "2021-05-01")], 8],
    ["the show, while the second season was airing", [watch("show", "2026-01-16")], 5],
    ["each episode that was out", [season(1, "2021-05-01"), ...episodes("2026-01-16", 1, 2, 3)], 5],
    ["only part of what was ever out", [season(1, "2026-01-16"), ...episodes("2026-01-16", 1, 2)], 0],
    ["two of those that came since", [season(1, "2021-05-01"), ...episodes("2026-01-16", 1, 2)], 6],
    ["the first season, long after the second came out", [season(1, "2026-06-01")], 0],
    ["part of the first season only", [watch("episode", "2021-05-01", { season_number: 1, episode_number: 1 })], 0],
    ["a first season watched again since", [season(1, "2021-05-01"), season(1, "2026-06-01")], 8],
    ["a special since", [season(1, "2021-05-01"), watch("episode", "2026-06-01", { season_number: 0, episode_number: 1 })], 8],
    ["the first of the new ones", [season(1, "2021-05-01"), ...episodes("2026-06-01", 1)], 7],
    ["one more after keeping up weekly", [season(1, "2021-05-01"), ...episodes("2026-01-16", 1, 2, 3), ...episodes("2026-06-01", 4)], 4],
  ]) {
    it(`answers ${expected} after ${name}`, () => {
      assert.equal(count(watches), expected);
    });
  }

  it("takes a rating as the mark when nothing is logged", () => {
    const ratings = [{ media_type: "show", season_number: null, created_at: "2021-05-01T12:00:00" }];

    assert.equal(count([], { ratings }), 8);
  });

  it("does not move the day for a rating given later", () => {
    const ratings = [{ media_type: "season", season_number: 1, created_at: "2026-06-01T12:00:00" }];

    assert.equal(count([season(1, "2021-05-01")], { ratings }), 8);
  });

  for (const [name, seasonNumber, expected] of [
    ["a season watched while airing", 2, 5],
    ["a season fully seen", 1, 0],
    ["the specials", 0, 0],
  ]) {
    it(`answers ${expected} for ${name}`, () => {
      assert.equal(count([season(1, "2021-05-01"), season(2, "2026-01-16")], {}, seasonNumber), expected);
    });
  }

  it("answers 0 for a season never started", () => {
    assert.equal(count([season(1, "2021-05-01")], {}, 2), 0);
  });
});

// Contract: catchUp({showId, seasons, episodes, upTo, watches, ratings, today})
// names what to log so everything up to and including episode `upTo` counts as
// seen: each earlier season as one, then the episodes of the chosen season, or
// that season as one when `upTo` is its last. What is seen already is left out,
// and so are specials. A season the show does not have throws a RangeError.
describe("catchUp", () => {
  const seasons = [
    { id: 100, season_number: 0, episode_count: 2, air_date: "2019-01-01" },
    { id: 101, season_number: 1, episode_count: 6, air_date: "2020-01-01" },
    { id: 102, season_number: 2, episode_count: 6, air_date: "2021-01-01" },
    { id: 103, season_number: 3, episode_count: 3, air_date: "2022-01-01" },
  ];
  const episodes = [1, 2, 3].map((n) => ({ id: 300 + n, episode_number: n }));
  const targets = (more = {}) =>
    catchUp({ showId: 7, seasons, episodes, upTo: { seasonNumber: 3, episodeNumber: 2 }, watches: [], ratings: [], today: "2026-12-08", ...more });
  const named = (more) => targets(more).map((t) => (t.mediaType === "season" ? `S${t.seasonNumber}` : `S${t.seasonNumber}E${t.episodeNumber}`));
  const watched = (media_type, season_number, episode_number) => ({ media_type, season_number, episode_number, watched_at: "2026-02-01", is_undated: false });

  it("names the earlier seasons and the episodes of the chosen one", () => {
    assert.deepEqual(named(), ["S1", "S2", "S3E1", "S3E2"]);
  });

  it("gives each its TMDB id, show and numbers", () => {
    const [season, , episode] = targets();

    assert.deepEqual(
      [season, episode],
      [
        { mediaType: "season", tmdbId: 101, showId: 7, seasonNumber: 1 },
        { mediaType: "episode", tmdbId: 301, showId: 7, seasonNumber: 3, episodeNumber: 1 },
      ],
    );
  });

  for (const [name, more, expected] of [
    ["a season already logged", { watches: [watched("season", 1)] }, ["S2", "S3E1", "S3E2"]],
    ["a season whose episodes are all logged", { watches: [1, 2, 3, 4, 5, 6].map((n) => watched("episode", 2, n)) }, ["S1", "S3E1", "S3E2"]],
    ["an episode already logged", { watches: [watched("episode", 3, 1)] }, ["S1", "S2", "S3E2"]],
    ["an episode already rated", { ratings: [{ media_type: "episode", season_number: 3, episode_number: 2 }] }, ["S1", "S2", "S3E1"]],
    ["a whole show already watched", { watches: [{ media_type: "show", watched_at: null, is_undated: true }] }, []],
  ]) {
    it(`leaves out ${name}`, () => {
      assert.deepEqual(named(more), expected);
    });
  }

  it("takes the chosen season as one when its last episode is chosen", () => {
    assert.deepEqual(named({ upTo: { seasonNumber: 3, episodeNumber: 3 } }), ["S1", "S2", "S3"]);
  });

  it("keeps to episodes while more of the season is still to come", () => {
    const upTo = { seasonNumber: 3, episodeNumber: 2 };

    assert.deepEqual(named({ upTo, episodes: episodes.slice(0, 2) }), ["S1", "S2", "S3E1", "S3E2"]);
  });

  for (const seasonNumber of [0, 9]) {
    it(`refuses season ${seasonNumber}`, () => {
      assert.throws(() => targets({ upTo: { seasonNumber, episodeNumber: 1 } }), RangeError);
    });
  }
});

// Contract: catchUpRows(profileId, targets, day, today) gives the watch_log rows of
// many parts watched at once: on `day`, or without a date when it is null. A day
// that is empty or after today throws a RangeError.
describe("catchUpRows", () => {
  const targets = [{ mediaType: "episode", tmdbId: 5, showId: 7, seasonNumber: 2, episodeNumber: 3 }];
  const part = { profile_id: "u1", media_type: "episode", tmdb_id: 5, tmdb_show_id: 7, season_number: 2, episode_number: 3 };

  it("dates each row with the day given", () => {
    assert.deepEqual(catchUpRows("u1", targets, "2026-12-07", "2026-12-08"), [{ ...part, watched_at: "2026-12-07" }]);
  });

  it("marks each row undated without a day", () => {
    assert.deepEqual(catchUpRows("u1", targets, null, "2026-12-08"), [{ ...part, is_undated: true }]);
  });

  for (const day of ["", "2026-12-09"]) {
    it(`refuses the day "${day}"`, () => {
      assert.throws(() => catchUpRows("u1", targets, day, "2026-12-08"), RangeError);
    });
  }
});
