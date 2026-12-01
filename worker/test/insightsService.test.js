import { describe, it, expect } from "vitest";
import {
  getStreaks,
  getStreaksForViewer,
  DEFAULT_TIME_ZONE,
} from "../src/insights/service.js";

// Contract for getStreaks({ repo, now, userId }) — decided 2026-11-18:
// - returns { current, longest, lastWatchedOn, timeZone }
// - timeZone is the zone that was actually used for the calculation
// - "today" is the calendar date of the instant now() in the user's timezone
// - the timezone comes from repo.getTimeZone(userId)
// - a missing or invalid timezone falls back to DEFAULT_TIME_ZONE, which is "Europe/Berlin" (decision 13: the fallback lives in the service, not in the date core)
// - the dates come from repo.distinctWatchDates(userId) as YYYY-MM-DD text, never as Date objects
// - the streak rules stay in computeStreaks, the service adds none
// - a stored date the date core cannot read (before the year 1900, after 9999, "BC") is left out instead of failing the request (decided 2026-12-01: watch_log has no CHECK on watched_at, so one odd row must not turn the whole endpoint into a 500)
// - an error from the repo is not caught, it reaches the caller
// - an invalid now() throws a RangeError
// - the service reads nothing from the outside world itself: repo and now are passed in, so the same input gives the same result whatever the machine's timezone

// A fake repo: plain objects, no database. A user without an entry has no timezone and no logs,
// and a profile without an entry in `visibility` does not exist.
function makeFakeRepo({ timeZones = {}, dates = {}, visibility = {} } = {}) {
  return {
    getTimeZone: async (userId) => timeZones[userId] ?? null,
    distinctWatchDates: async (userId) => dates[userId] ?? [],
    getVisibilityFacts: async (_viewerId, profileId) =>
      visibility[profileId] ?? {
        exists: false,
        isPrivate: false,
        isBlocked: false,
      },
  };
}

// A fixed clock: the instant never changes, whatever the day the tests run.
function clockAt(isoInstant) {
  return () => new Date(isoInstant);
}

describe("getStreaks", () => {
  it("returns the streaks of the user's logs and the zone it used", async () => {
    // given: three days in a row ending today (6 November in Berlin)
    const repo = makeFakeRepo({
      timeZones: { u1: "Europe/Berlin" },
      dates: { u1: ["2026-11-04", "2026-11-05", "2026-11-06"] },
    });
    const now = clockAt("2026-11-06T10:00:00Z");
    // when
    const result = await getStreaks({ repo, now, userId: "u1" });
    // then
    expect(result).toEqual({
      current: 3,
      longest: 3,
      lastWatchedOn: "2026-11-06",
      timeZone: "Europe/Berlin",
    });
  });

  it.each([
    ["Europe/Berlin", 2],
    ["Pacific/Auckland", 0],
  ])(
    "decides what today is in the user's timezone: %s gives a current streak of %i",
    async (timeZone, expectedCurrent) => {
      // given: logs on 4 and 5 November, and the instant 6 November 22:30 UTC.
      // In Berlin that is still 6 November (23:30), so the streak is alive.
      // In Auckland it is already 7 November (11:30), a day was missed.
      const repo = makeFakeRepo({
        timeZones: { u1: timeZone },
        dates: { u1: ["2026-11-04", "2026-11-05"] },
      });
      const now = clockAt("2026-11-06T22:30:00Z");
      // when
      const result = await getStreaks({ repo, now, userId: "u1" });
      // then
      expect(result.current).toBe(expectedCurrent);
      expect(result.longest).toBe(2);
      expect(result.timeZone).toBe(timeZone);
    },
  );

  it.each([
    ["no timezone stored", null],
    ["an invalid timezone stored", "Mars/Phobos"],
  ])(
    "falls back to the default timezone when there is %s",
    async (_name, stored) => {
      // given: a log on 7 November and the instant 6 November 23:30 UTC.
      // In Berlin it is already 7 November (00:30), so the log counts as today.
      // In UTC it would still be 6 November and the log would lie in the future.
      const repo = makeFakeRepo({
        timeZones: { u1: stored },
        dates: { u1: ["2026-11-07"] },
      });
      const now = clockAt("2026-11-06T23:30:00Z");
      // when
      const result = await getStreaks({ repo, now, userId: "u1" });
      // then
      expect(result).toEqual({
        current: 1,
        longest: 1,
        lastWatchedOn: "2026-11-07",
        timeZone: DEFAULT_TIME_ZONE,
      });
    },
  );

  it.each([
    ["a year before 1900", "0050-01-01"],
    ["a year after 9999", "10000-01-01"],
    ["a BC date", "0044-03-15 BC"],
    ["a day that does not exist", "2026-02-30"],
  ])(
    "leaves out a stored date it cannot read (%s) and counts the others",
    async (_name, unreadable) => {
      // given: two good days in a row ending today (6 November in Berlin) and one odd row
      const repo = makeFakeRepo({
        timeZones: { u1: "Europe/Berlin" },
        dates: { u1: [unreadable, "2026-11-05", "2026-11-06"] },
      });
      const now = clockAt("2026-11-06T10:00:00Z");
      // when
      const result = await getStreaks({ repo, now, userId: "u1" });
      // then
      expect(result).toEqual({
        current: 2,
        longest: 2,
        lastWatchedOn: "2026-11-06",
        timeZone: "Europe/Berlin",
      });
    },
  );

  it("gives zeros for a user without logs", async () => {
    // given
    const repo = makeFakeRepo();
    const now = clockAt("2026-11-06T10:00:00Z");
    // when
    const result = await getStreaks({ repo, now, userId: "u1" });
    // then
    expect(result).toEqual({
      current: 0,
      longest: 0,
      lastWatchedOn: null,
      timeZone: DEFAULT_TIME_ZONE,
    });
  });

  it("uses only the data of the user it was asked for", async () => {
    // given: two users with different logs and different timezones
    const repo = makeFakeRepo({
      timeZones: { u1: "Pacific/Auckland", u2: "Europe/Berlin" },
      dates: {
        u1: ["2026-11-06"],
        u2: ["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06"],
      },
    });
    const now = clockAt("2026-11-06T10:00:00Z");
    // when
    const result = await getStreaks({ repo, now, userId: "u2" });
    // then
    expect(result.current).toBe(4);
    expect(result.timeZone).toBe("Europe/Berlin");
  });

  it.each([["getTimeZone"], ["distinctWatchDates"]])(
    "does not catch an error from the repo (%s)",
    async (failingMethod) => {
      // given: a repo whose database call fails
      const repo = makeFakeRepo();
      repo[failingMethod] = async () => {
        throw new Error("database is down");
      };
      const now = clockAt("2026-11-06T10:00:00Z");
      // when
      const call = getStreaks({ repo, now, userId: "u1" });
      // then
      await expect(call).rejects.toThrow("database is down");
    },
  );

  it.each([
    ["an invalid Date", () => new Date("garbage")],
    ["a string", () => "2026-11-06"],
    ["null", () => null],
  ])("throws a RangeError when now() returns %s", async (_name, now) => {
    // given
    const repo = makeFakeRepo({ timeZones: { u1: "Europe/Berlin" } });
    // when
    const call = getStreaks({ repo, now, userId: "u1" });
    // then
    await expect(call).rejects.toThrow(RangeError);
  });

  it("uses Europe/Berlin as the default timezone", () => {
    // given / when / then: the value the database column default is planned to have too
    expect(DEFAULT_TIME_ZONE).toBe("Europe/Berlin");
  });
});

// Contract for getStreaksForViewer({ repo, now, viewerId, profileId }) — decided 2026-11-18:
// - returns the result of getStreaks for profileId, or null when the viewer may not see it
// - a viewer always sees their own streak (viewerId equals profileId)
// - someone else sees it only when the profile exists, is public and has no block in either direction
// - a private profile's streak is not visible to anybody else, not even to an accepted observer
// - a profile that does not exist gives null, the same as a denial, so nothing tells them apart
// - an error from the repo is not caught, it reaches the caller

const PUBLIC = { exists: true, isPrivate: false, isBlocked: false };

describe("getStreaksForViewer", () => {
  // 12:00 UTC is 7 November in Auckland (01:00) but still 6 November in Berlin (13:00).
  const now = clockAt("2026-11-06T12:00:00Z");
  const profileData = {
    timeZones: { profile: "Pacific/Auckland", viewer: "Europe/Berlin" },
    dates: {
      profile: ["2026-11-06", "2026-11-07"],
      viewer: ["2026-11-06"],
    },
  };

  it("shows a viewer their own streak without asking about visibility", async () => {
    // given: the viewer's own profile; asking the repo about visibility would fail
    const repo = makeFakeRepo(profileData);
    repo.getVisibilityFacts = async () => {
      throw new Error("must not be called for the own profile");
    };
    // when
    const result = await getStreaksForViewer({
      repo,
      now,
      viewerId: "viewer",
      profileId: "viewer",
    });
    // then
    expect(result).toEqual({
      current: 1,
      longest: 1,
      lastWatchedOn: "2026-11-06",
      timeZone: "Europe/Berlin",
    });
  });

  it("shows another user's streak, calculated from that user's data, when the profile is public", async () => {
    // given: a public profile in a different timezone than the viewer
    const repo = makeFakeRepo({
      ...profileData,
      visibility: { profile: PUBLIC },
    });
    // when
    const result = await getStreaksForViewer({
      repo,
      now,
      viewerId: "viewer",
      profileId: "profile",
    });
    // then: today is 7 November in the profile's zone, so both logs make a streak of 2
    // (in the viewer's Berlin zone it would be 6 November and the log on the 7th would not count)
    expect(result).toEqual({
      current: 2,
      longest: 2,
      lastWatchedOn: "2026-11-07",
      timeZone: "Pacific/Auckland",
    });
  });

  it.each([
    ["a private profile", { ...PUBLIC, isPrivate: true }],
    [
      "a private profile, even for an accepted observer",
      { ...PUBLIC, isPrivate: true, isAcceptedObserver: true },
    ],
    ["a blocked profile", { ...PUBLIC, isBlocked: true }],
    [
      "a private profile that is also blocked",
      { ...PUBLIC, isPrivate: true, isBlocked: true },
    ],
    ["a profile that does not exist", { ...PUBLIC, exists: false }],
  ])("gives null for %s", async (_name, facts) => {
    // given
    const repo = makeFakeRepo({
      ...profileData,
      visibility: { profile: facts },
    });
    // when
    const result = await getStreaksForViewer({
      repo,
      now,
      viewerId: "viewer",
      profileId: "profile",
    });
    // then
    expect(result).toBeNull();
  });

  it("answers an unknown profile exactly like a private one, so nothing tells them apart", async () => {
    // given: one private profile and one id nobody has
    const repo = makeFakeRepo({
      ...profileData,
      visibility: { profile: { ...PUBLIC, isPrivate: true } },
    });
    const ask = (profileId) =>
      getStreaksForViewer({ repo, now, viewerId: "viewer", profileId });
    // when
    const [privateAnswer, unknownAnswer] = await Promise.all([
      ask("profile"),
      ask("nobody"),
    ]);
    // then
    expect(unknownAnswer).toStrictEqual(privateAnswer);
  });

  it("does not load the watch dates of a profile the viewer may not see", async () => {
    // given: a private profile, and a repo that fails if its logs are read
    const repo = makeFakeRepo({
      ...profileData,
      visibility: { profile: { ...PUBLIC, isPrivate: true } },
    });
    repo.distinctWatchDates = async () => {
      throw new Error("must not be read for a denied viewer");
    };
    // when
    const result = await getStreaksForViewer({
      repo,
      now,
      viewerId: "viewer",
      profileId: "profile",
    });
    // then
    expect(result).toBeNull();
  });

  it("does not catch an error from the repo", async () => {
    // given: the visibility lookup fails
    const repo = makeFakeRepo(profileData);
    repo.getVisibilityFacts = async () => {
      throw new Error("database is down");
    };
    // when
    const call = getStreaksForViewer({
      repo,
      now,
      viewerId: "viewer",
      profileId: "profile",
    });
    // then
    await expect(call).rejects.toThrow("database is down");
  });
});
