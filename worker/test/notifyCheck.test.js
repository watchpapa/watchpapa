import { describe, expect, it } from "vitest";
import { checkTitle } from "../src/notify/check.js";

const NOW = new Date("2026-12-09T00:10:00Z");
const NETFLIX = 8;
const MOVIE = { mediaType: "movie", tmdbId: 603 };
const SHOW = { mediaType: "show", tmdbId: 1399 };

const viewer = (more) => ({
  id: "me",
  timeZone: "Europe/Berlin",
  region: "PL",
  watchRegions: ["PL"],
  providerIds: [NETFLIX],
  wants: { episodes: true, movies: true, streaming: true },
  followedOn: "2026-11-01",
  list: null,
  watches: [],
  ratings: [],
  ...more,
});

const onNetflix = { results: { PL: { flatrate: [{ provider_id: NETFLIX }] } } };

const movie = (releaseDay, providers) => ({
  release_date: releaseDay,
  release_dates: { results: [] },
  "watch/providers": providers,
});

function fakeRepo({ viewers = [viewer()], checked = ["PL"], sent = [] } = {}) {
  const done = { sent: [], offers: null, checked: null };
  return {
    done,
    viewers: async () => viewers,
    knownOffers: async () => [],
    checkedRegions: async () => checked,
    send: async (draft) => {
      if (sent.includes(draft.key)) {
        return false;
      }
      done.sent.push(draft);
      return true;
    },
    saveOffers: async (_title, { offers }) => {
      done.offers = offers;
    },
    markChecked: async (_title, { today, regions }) => {
      done.checked = { day: today, regions };
    },
  };
}

const check = async ({ title, tmdb, ...setup }) => {
  const repo = fakeRepo(setup);
  await checkTitle({ title, repo, tmdb, now: NOW });
  return repo.done;
};

const movieTmdb = (facts) => ({ movie: async () => facts });

// Contract: checkTitle({ title, repo, tmdb, now }) sends each viewer of a title
// what is new about it, timed for their morning, then records what it saw.
describe("checkTitle for a movie", () => {
  it("sends a release for the morning of its day", async () => {
    const done = await check({
      title: MOVIE,
      tmdb: movieTmdb(movie("2026-12-10")),
    });

    expect(done.sent).toEqual([
      {
        profileId: "me",
        key: "movie:603:release",
        type: "movie_release",
        mediaType: "movie",
        tmdbId: 603,
        deliverAt: new Date("2026-12-10T07:00:00Z"),
        detail: {
          kind: "release",
          day: "2026-12-10",
          region: "PL",
          reason: "following",
        },
      },
    ]);
  });

  it("sends an arrival for the next morning", async () => {
    const done = await check({
      title: MOVIE,
      tmdb: movieTmdb(movie("2020-01-01", onNetflix)),
      viewers: [viewer({ list: { name: "Weekend", addedOn: "2026-03-04" } })],
    });

    expect(done.sent[0]).toMatchObject({
      type: "streaming",
      deliverAt: new Date("2026-12-09T07:00:00Z"),
      detail: {
        offer: "flatrate",
        providerIds: [NETFLIX],
        reason: "list",
        listName: "Weekend",
        listedOn: "2026-03-04",
      },
    });
  });

  it("joins a release and an arrival into one", async () => {
    const done = await check({
      title: MOVIE,
      tmdb: movieTmdb(movie("2026-12-09", onNetflix)),
    });

    expect(done.sent.map((draft) => [draft.type, draft.detail.offer])).toEqual([
      ["movie_release", "flatrate"],
    ]);
  });

  it("still sends the arrival when the release was sent before", async () => {
    const done = await check({
      title: MOVIE,
      tmdb: movieTmdb(movie("2026-12-09", onNetflix)),
      sent: ["movie:603:release"],
    });

    expect(done.sent.map((draft) => draft.type)).toEqual(["streaming"]);
  });

  it.each([
    [
      "who has watched it",
      { watches: [{ media_type: "movie", watched_at: "2026-12-01" }] },
    ],
    ["who has rated it", { ratings: [{ media_type: "movie" }] }],
    ["who switched these off", { wants: { movies: false, streaming: false } }],
  ])("sends nothing to someone %s", async (_name, more) => {
    const done = await check({
      title: MOVIE,
      tmdb: movieTmdb(movie("2026-12-09", onNetflix)),
      viewers: [viewer(more)],
    });

    expect(done.sent).toEqual([]);
  });

  it("keeps quiet about a release from before you added it", async () => {
    const done = await check({
      title: MOVIE,
      tmdb: movieTmdb(movie("2026-12-08")),
      viewers: [viewer({ followedOn: "2026-12-09" })],
    });

    expect(done.sent).toEqual([]);
  });

  it("records the offers and countries it looked at", async () => {
    const done = await check({
      title: MOVIE,
      tmdb: movieTmdb(movie("2020-01-01", onNetflix)),
      checked: [],
    });

    expect(done).toEqual({
      sent: [],
      offers: [{ region: "PL", providerId: NETFLIX, offer: "flatrate" }],
      checked: { day: "2026-12-09", regions: ["PL"] },
    });
  });

  it("only records the day for a title TMDB no longer has", async () => {
    const done = await check({ title: MOVIE, tmdb: movieTmdb(null) });

    expect(done.checked).toEqual({ day: "2026-12-09", regions: ["PL"] });
  });
});

describe("checkTitle for a show", () => {
  const episodes = [
    { episode_number: 1, air_date: "2026-12-01" },
    { episode_number: 2, air_date: "2026-12-08" },
  ];
  const tmdb = {
    show: async () => ({
      seasons: [{ season_number: 1, episode_count: 8, air_date: "2026-12-01" }],
      last_episode_to_air: {
        season_number: 1,
        episode_number: 2,
        air_date: "2026-12-08",
      },
      "watch/providers": onNetflix,
    }),
    season: async () => ({ season_number: 1, episodes }),
  };

  it("announces yesterday's episode this morning, naming the service", async () => {
    const watches = [
      {
        media_type: "episode",
        season_number: 1,
        episode_number: 1,
        watched_at: "2026-12-02",
      },
    ];

    const done = await check({
      title: SHOW,
      tmdb,
      viewers: [viewer({ watches })],
      checked: [],
    });

    expect(done.sent).toEqual([
      expect.objectContaining({
        key: "episodes:1399:2026-12-08",
        type: "episodes",
        deliverAt: new Date("2026-12-09T07:00:00Z"),
        detail: expect.objectContaining({
          season: 1,
          first: 2,
          state: "caught_up",
          offer: null,
          providerIds: [NETFLIX],
        }),
      }),
    ]);
  });

  it("tells a follower who has not started about the episode", async () => {
    const done = await check({ title: SHOW, tmdb, checked: [] });

    expect(done.sent.map((draft) => draft.detail.reason)).toEqual([
      "following",
    ]);
  });

  it("asks for no season when nothing aired lately", async () => {
    const quiet = {
      show: async () => ({
        seasons: [],
        last_episode_to_air: { season_number: 1, air_date: "2025-01-01" },
      }),
      season: async () => {
        throw new Error("not needed");
      },
    };

    const done = await check({ title: SHOW, tmdb: quiet });

    expect(done.sent).toEqual([]);
  });

  it("tells someone who only watched it nothing about services", async () => {
    const watches = [
      { media_type: "season", season_number: 1, watched_at: "2026-12-02" },
    ];

    const done = await check({
      title: SHOW,
      tmdb: {
        ...tmdb,
        season: async () => ({ season_number: 1, episodes: [] }),
      },
      viewers: [viewer({ followedOn: null, watches })],
    });

    expect(done.sent).toEqual([]);
  });
});
