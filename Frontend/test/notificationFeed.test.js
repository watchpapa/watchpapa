// node --test (npm test). What a title notification says and how the bell groups
// and filters notifications.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NOTIFICATION_FILTERS, groupByDay, titleNotificationText } from "../src/lib/notificationFeed.js";

const TODAY = "2026-12-08";
const words = { title: "Dark", services: "Netflix", today: TODAY };
const say = (type, detail) => titleNotificationText({ type, detail }, words);

const episodes = (more) => ({ season: 7, first: 3, last: 3, state: "caught_up", waiting: 0, reason: "watching", ...more });

// Contract: titleNotificationText({type, detail}, {title, services, today}) gives the headline and the line under it.
describe("titleNotificationText for episodes", () => {
  for (const [name, detail, headline] of [
    ["one episode", {}, "Dark S7E3 is out"],
    ["several", { last: 5 }, "Dark S7E3 to E5 are out"],
    ["a new season", { first: 1, last: 1, isPremiere: true }, "Season 7 of Dark has started"],
    ["a new show", { season: 1, first: 1, last: 1, isPremiere: true }, "Dark has premiered"],
    ["a new season with two", { first: 1, last: 2, isPremiere: true }, "Season 7 of Dark has started with 2 episodes"],
    ["a finale", { isFinale: true }, "The season 7 finale of Dark is out"],
    ["a season at once", { first: 1, last: 10, isPremiere: true, isWholeSeason: true }, "All 10 episodes of Dark season 7 are out"],
  ]) {
    it(`names ${name}`, () => {
      assert.equal(say("episodes", episodes(detail)).headline, headline);
    });
  }

  for (const [name, detail, context] of [
    ["is up to date", {}, "You're caught up."],
    ["has one waiting", { state: "waiting", waiting: 1 }, "You have 1 episode to watch first."],
    ["is behind", { state: "behind", waiting: 14, at: { season: 6, episode: 2 } }, "You're at S6E2, 14 episodes behind."],
    ["follows it", { state: "new", reason: "following" }, "It's on your calendar."],
    ["listed it", { state: "new", reason: "list", listName: "Weekend" }, "It's on your “Weekend” list."],
    ["has the service", { providerIds: [8], offer: null }, "You're caught up. Included on Netflix."],
  ]) {
    it(`tells someone who ${name}`, () => {
      assert.equal(say("episodes", episodes(detail)).context, context);
    });
  }
});

describe("titleNotificationText for releases and arrivals", () => {
  for (const [name, type, detail, expected] of [
    ["a cinema release", "movie_release", { kind: "cinema", reason: "following" }, ["Dark is in cinemas", "It's on your calendar."]],
    ["a digital release that is included", "movie_release", { kind: "digital", reason: "following", offer: "flatrate", providerIds: [8] }, ["Dark is out digitally", "It's on your calendar. Included on Netflix."]],
    ["a release to rent", "movie_release", { kind: "release", reason: "following", offer: "rent", providerIds: [8] }, ["Dark is out", "It's on your calendar. You can rent it on Netflix."]],
    ["an arrival", "streaming", { offer: "flatrate", reason: "list", listName: "Weekend", listedOn: "2026-03-04" }, ["Dark is now on Netflix", "Included in your subscription. It's been on your “Weekend” list since March."]],
    ["an arrival with ads", "streaming", { offer: "ads", reason: "following" }, ["Dark is now free with ads on Netflix", "It's on your calendar."]],
    ["a rental", "streaming", { offer: "rent", reason: "list", listName: "Weekend", listedOn: "2026-12-01" }, ["Dark can now be rented on Netflix", "It's on your “Weekend” list."]],
    ["a purchase", "streaming", { offer: "buy", reason: "list", listName: "Weekend", listedOn: "2025-12-01" }, ["Dark can now be bought on Netflix", "It's been on your “Weekend” list since December 2025."]],
    ["a rental that became included", "streaming", { offer: "flatrate", was: "rent", reason: "following" }, ["Dark is now included on Netflix", "No need to rent it any more. It's on your calendar."]],
  ]) {
    it(`words ${name}`, () => {
      const { headline, context } = say(type, detail);

      assert.deepEqual([headline, context], expected);
    });
  }
});

// Contract: groupByDay(items, today) keeps the order and gathers what arrived on
// the same local day under one label.
describe("groupByDay", () => {
  const at = (id, deliver_at) => ({ id, deliver_at });

  it("labels today, yesterday and older days", () => {
    const items = [at(1, "2026-12-08T08:00:00"), at(2, "2026-12-08T08:00:00"), at(3, "2026-12-07T08:00:00"), at(4, "2025-11-30T08:00:00")];

    assert.deepEqual(
      groupByDay(items, TODAY).map((group) => [group.label, group.items.map((item) => item.id)]),
      [["Today", [1, 2]], ["Yesterday", [3]], ["30 November 2025", [4]]],
    );
  });
});

describe("NOTIFICATION_FILTERS", () => {
  it("gives every type exactly one filter, apart from All", () => {
    const types = NOTIFICATION_FILTERS.flatMap((filter) => filter.types ?? []);

    assert.deepEqual(types.sort(), ["episodes", "movie_release", "new_observer", "observe_request", "request_accepted", "streaming"]);
  });
});
