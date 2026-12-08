// Run: npm test
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { reloadOnMissingChunk } from "../src/lib/missingChunk.js";

// Contract: after reloadOnMissingChunk({target, storage, reload, now}), a page file
// that cannot be loaded ("vite:preloadError") reloads the app, which fetches the
// current file names. A second failure within a minute does not reload again, so a
// file that stays broken cannot loop; its error is left to be shown.
describe("reloadOnMissingChunk", () => {
  function app() {
    const values = new Map();
    const state = { reloads: 0, time: 1_000_000 };
    const target = new EventTarget();
    reloadOnMissingChunk({
      target,
      storage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
      reload: () => state.reloads++,
      now: () => state.time,
    });
    const fail = () => {
      const event = new Event("vite:preloadError", { cancelable: true });
      target.dispatchEvent(event);
      return event;
    };
    return { state, fail };
  }

  it("reloads and holds the error back", () => {
    const { state, fail } = app();

    const event = fail();

    assert.deepEqual([state.reloads, event.defaultPrevented], [1, true]);
  });

  it("lets a failure right after that show", () => {
    const { state, fail } = app();
    fail();
    state.time += 30_000;

    const event = fail();

    assert.deepEqual([state.reloads, event.defaultPrevented], [1, false]);
  });

  it("reloads again for a later failure", () => {
    const { state, fail } = app();
    fail();
    state.time += 61_000;

    fail();

    assert.equal(state.reloads, 2);
  });
});
