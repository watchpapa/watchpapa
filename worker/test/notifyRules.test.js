import { describe, expect, it } from "vitest";
import { episodeNews } from "../src/notify/episodes.js";
import { movieReleases } from "../src/notify/movies.js";
import { currentOffers, includedOn, offerNews } from "../src/notify/offers.js";
import { morningOf, nextMorning } from "../src/notify/morning.js";

const NETFLIX = 8;
const MAX = 1899;
const APPLE = 2;

// Contract: currentOffers(watchProviders, regions) lists TMDB's offers in those
// countries as { region, providerId, offer }.
describe("currentOffers", () => {
  const providers = {
    results: {
      PL: {
        flatrate: [{ provider_id: NETFLIX }],
        rent: [{ provider_id: APPLE }],
      },
      US: { flatrate: [{ provider_id: MAX }] },
    },
  };

  it("lists the offers of the wanted countries only", () => {
    expect(currentOffers(providers, ["PL"])).toEqual([
      { region: "PL", providerId: NETFLIX, offer: "flatrate" },
      { region: "PL", providerId: APPLE, offer: "rent" },
    ]);
  });

  it("is empty when TMDB knows of none", () => {
    expect(currentOffers(undefined, ["PL"])).toEqual([]);
  });
});

// Contract: offerNews(...) says what became better for a viewer on their own
// services and countries: nothing -> rent or buy -> watch without paying extra.
// Countries looked at for the first time give no news.
describe("offerNews", () => {
  const offer = (offerName, providerId = NETFLIX, region = "PL") => ({
    region,
    providerId,
    offer: offerName,
  });
  const news = (offers, known = [], more = {}) =>
    offerNews({
      offers,
      known,
      regions: ["PL"],
      providerIds: [NETFLIX, MAX, APPLE],
      checkedRegions: ["PL"],
      ...more,
    });

  it("names the service a title arrived on, included", () => {
    expect(news([offer("flatrate")])).toEqual({
      region: "PL",
      offer: "flatrate",
      providerIds: [NETFLIX],
      was: null,
    });
  });

  it("says a rental became included", () => {
    const found = news(
      [offer("rent", APPLE), offer("flatrate")],
      [offer("rent", APPLE)],
    );

    expect(found).toMatchObject({ offer: "flatrate", was: "rent" });
  });

  it("prefers watching to renting when both arrive", () => {
    const found = news([offer("buy", APPLE), offer("ads", MAX)]);

    expect(found).toMatchObject({ offer: "ads", providerIds: [MAX] });
  });

  it.each([
    ["it is on a service you do not have", [offer("flatrate", 999)], []],
    ["it is in another country", [offer("flatrate", NETFLIX, "US")], []],
    [
      "you could already watch it elsewhere",
      [offer("flatrate"), offer("flatrate", MAX)],
      [offer("flatrate")],
    ],
    [
      "only another rental arrived",
      [offer("rent", APPLE), offer("buy")],
      [offer("rent", APPLE)],
    ],
    ["nothing changed", [offer("flatrate")], [offer("flatrate")]],
  ])("says nothing when %s", (_name, offers, known) => {
    expect(news(offers, known)).toBeNull();
  });

  it("says nothing about a country it never looked at before", () => {
    expect(news([offer("flatrate")], [], { checkedRegions: [] })).toBeNull();
  });

  it("names where a title is already included", () => {
    const offers = [offer("rent", APPLE), offer("flatrate", MAX)];

    expect(
      includedOn({ offers, regions: ["PL"], providerIds: [MAX, APPLE] }),
    ).toEqual({ region: "PL", providerIds: [MAX] });
  });
});

// Contract: movieReleases(movie, region, days) gives the releases of a country
// on those days as { day, kind }; kind is cinema or digital, or "release" when
// TMDB has nothing for the country.
describe("movieReleases", () => {
  const release = (type, day) => ({
    type,
    release_date: `${day}T00:00:00.000Z`,
  });
  const movie = {
    release_date: "2026-12-01",
    release_dates: {
      results: [
        {
          iso_3166_1: "PL",
          release_dates: [release(3, "2026-12-18"), release(4, "2027-02-01")],
        },
      ],
    },
  };

  it.each([
    ["PL", "2026-12-18", [{ day: "2026-12-18", kind: "cinema" }]],
    ["PL", "2027-02-01", [{ day: "2027-02-01", kind: "digital" }]],
    ["PL", "2026-12-01", []],
    ["DE", "2026-12-01", [{ day: "2026-12-01", kind: "release" }]],
  ])("in %s on %s", (region, day, expected) => {
    expect(movieReleases(movie, region, [day])).toEqual(expected);
  });
});

// Contract: episodeNews({ show, season, fresh, viewer }) is what to tell one
// viewer about episodes of one season that aired on one day, or null. Someone
// more than two episodes behind hears of new seasons only, and so does someone
// who only has the show on a list and has not started it.
describe("episodeNews", () => {
  const show = {
    seasons: [
      { season_number: 1, episode_count: 6, air_date: "2025-01-01" },
      { season_number: 2, episode_count: 6, air_date: "2026-11-01" },
    ],
  };
  const season = {
    season_number: 2,
    episodes: [1, 2, 3, 4, 5, 6].map((number) => ({
      episode_number: number,
      air_date: `2026-11-0${number}`,
    })),
  };
  const watched = (kind, seasonNumber, episodeNumber) => ({
    media_type: kind,
    season_number: seasonNumber,
    episode_number: episodeNumber,
    watched_at: "2026-10-01",
  });
  const firstSeason = watched("season", 1);
  const viewer = (more) => ({
    watches: [],
    ratings: [],
    followedOn: null,
    list: null,
    ...more,
  });
  const news = (numbers, who) =>
    episodeNews({
      show,
      season,
      fresh: season.episodes.filter((e) => numbers.includes(e.episode_number)),
      viewer: viewer(who),
    });

  it("tells someone up to date that they are", () => {
    const watches = [firstSeason, watched("episode", 2, 1)];

    expect(news([2], { watches })).toMatchObject({
      season: 2,
      first: 2,
      last: 2,
      state: "caught_up",
      waiting: 0,
      reason: "watching",
    });
  });

  it("counts what is waiting for someone slightly behind", () => {
    expect(news([3], { watches: [firstSeason] })).toMatchObject({
      state: "waiting",
      waiting: 2,
    });
  });

  it("says nothing about a later episode to someone far behind", () => {
    expect(news([5], { watches: [firstSeason] })).toBeNull();
  });

  it("tells someone far behind about a new season, and where they are", () => {
    const watches = [watched("episode", 1, 1), watched("episode", 1, 2)];

    expect(news([1], { watches })).toMatchObject({
      isPremiere: true,
      state: "behind",
      waiting: 4,
      at: { season: 1, episode: 2 },
    });
  });

  it("tells a follower who has not started about every episode", () => {
    expect(news([3], { followedOn: "2026-01-01" })).toMatchObject({
      state: "new",
      reason: "following",
    });
  });

  it("tells a list keeper who has not started about new seasons only", () => {
    const list = { name: "Weekend" };

    expect([news([3], { list }), news([1], { list })?.reason]).toEqual([
      null,
      "list",
    ]);
  });

  it("marks a whole season that arrived at once", () => {
    const found = news([1, 2, 3, 4, 5, 6], { watches: [firstSeason] });

    expect(found).toMatchObject({ isWholeSeason: true, first: 1, last: 6 });
  });

  it("marks the finale", () => {
    const watches = [
      firstSeason,
      ...[1, 2, 3, 4, 5].map((n) => watched("episode", 2, n)),
    ];

    expect(news([6], { watches })).toMatchObject({ isFinale: true });
  });

  it.each([
    ["the episode", [watched("episode", 2, 2)]],
    ["the season", [{ ...watched("season", 2), watched_at: "2026-11-09" }]],
  ])("says nothing to someone who has watched %s", (_name, seen) => {
    expect(news([2], { watches: [firstSeason, ...seen] })).toBeNull();
  });

  it("says nothing about specials", () => {
    const specials = { season_number: 0, episodes: season.episodes };

    expect(
      episodeNews({
        show,
        season: specials,
        fresh: specials.episodes.slice(0, 1),
        viewer: viewer({ followedOn: "2026-01-01" }),
      }),
    ).toBeNull();
  });
});

// Contract: morningOf(day, timeZone) is 08:00 of that day there; nextMorning is
// the first 08:00 there after `now`.
describe("morning", () => {
  it.each([
    ["Europe/Berlin", "2026-12-09", "2026-12-09T07:00:00.000Z"],
    ["Europe/Berlin", "2026-03-29", "2026-03-29T06:00:00.000Z"],
    ["America/Los_Angeles", "2026-12-09", "2026-12-09T16:00:00.000Z"],
    ["Pacific/Kiritimati", "2026-12-09", "2026-12-08T18:00:00.000Z"],
  ])("is 08:00 in %s on %s", (zone, day, expected) => {
    expect(morningOf(day, zone).toISOString()).toBe(expected);
  });

  it.each([
    ["2026-12-09T05:00:00Z", "2026-12-09T07:00:00.000Z"],
    ["2026-12-09T07:00:00Z", "2026-12-10T07:00:00.000Z"],
  ])("after %s comes %s", (now, expected) => {
    expect(nextMorning(new Date(now), "Europe/Berlin").toISOString()).toBe(
      expected,
    );
  });
});
