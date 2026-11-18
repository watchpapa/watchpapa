import { describe, it, expect } from "vitest";
import { getStreaks, DEFAULT_TIME_ZONE } from "../src/insights/service.js";

// Contract for getStreaks({ repo, now, userId }) — decided 2026-11-18:
// - returns { current, longest, lastWatchedOn, timeZone }
// - timeZone is the zone that was actually used for the calculation
// - "today" is the calendar date of the instant now() in the user's timezone
// - the timezone comes from repo.getTimeZone(userId)
// - a missing or invalid timezone falls back to DEFAULT_TIME_ZONE, which is "Europe/Berlin" (decision 13: the fallback lives in the service, not in the date core)
// - the dates come from repo.distinctWatchDates(userId) as YYYY-MM-DD text, never as Date objects
// - the streak rules stay in computeStreaks, the service adds none
// - an error from the repo is not caught, it reaches the caller
// - an invalid now() throws a RangeError
// - the service reads nothing from the outside world itself: repo and now are passed in, so the same input gives the same result whatever the machine's timezone

// A fake repo: plain objects, no database. A user without an entry has no timezone and no logs.
function makeFakeRepo({ timeZones = {}, dates = {} } = {}) {
  return {
    getTimeZone: async (userId) => timeZones[userId] ?? null,
    distinctWatchDates: async (userId) => dates[userId] ?? [],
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

describe.todo("getStreaksForViewer");
