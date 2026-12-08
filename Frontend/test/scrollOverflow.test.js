// node --test (npm test). When a scrolling list says there is more below.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hasContentBelow } from "../src/lib/scrollOverflow.js";

const box = (scrollTop) => ({ scrollHeight: 500, clientHeight: 200, scrollTop });

// Contract: hasContentBelow(box) is true while more than a pixel is left to scroll. A box
// that has left the page (null) has nothing below.
describe("hasContentBelow", () => {
  for (const [where, scrollTop, expected] of [
    ["at the top", 0, true],
    ["two pixels short of the end", 298, true],
    ["a fraction short of the end", 299.5, false],
    ["at the end", 300, false],
  ]) {
    it(`is ${expected} ${where}`, () => {
      assert.equal(hasContentBelow(box(scrollTop)), expected);
    });
  }

  // A size change can be reported after the page was left and before the watcher stops.
  it("is false for a box that is gone", () => {
    assert.equal(hasContentBelow(null), false);
  });
});
