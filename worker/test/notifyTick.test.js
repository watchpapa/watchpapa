import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { NOTIFY_CRON, checkDueTitles } from "../src/notify/tick.js";

const TITLES = [
  { mediaType: "movie", tmdbId: 1 },
  { mediaType: "movie", tmdbId: 2 },
];

// Contract: checkDueTitles({ repo, tmdb, now, limit }) checks the titles that
// are due. One that fails waits for tomorrow and does not stop the rest.
describe("checkDueTitles", () => {
  it("postpones a title that failed and goes on", async () => {
    const done = { postponed: [], checked: [] };
    const repo = {
      forgetOldSends: async () => {},
      dueTitles: async () => TITLES,
      viewers: async () => [],
      knownOffers: async () => [],
      checkedRegions: async () => [],
      saveOffers: async () => {},
      markChecked: async (title) => done.checked.push(title.tmdbId),
      postpone: async (title) => done.postponed.push(title.tmdbId),
    };
    const tmdb = {
      movie: async (id) => {
        if (id === 1) {
          throw new Error("TMDB is down");
        }
        return {};
      },
    };
    vi.spyOn(console, "error").mockImplementation(() => {});

    await checkDueTitles({ repo, tmdb, now: new Date("2026-12-09"), limit: 2 });

    expect(done).toEqual({ postponed: [1], checked: [2] });
  });
});

// Contract: the job has a cron trigger of its own, so its TMDB requests do not
// share the 50-request limit of the import job.
describe("cron triggers", () => {
  it("lists the trigger the job answers to", () => {
    const config = readFileSync(new URL("../wrangler.jsonc", import.meta.url));

    expect(String(config)).toContain(`"${NOTIFY_CRON}"`);
  });
});
