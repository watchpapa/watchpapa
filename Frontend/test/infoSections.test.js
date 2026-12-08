// node --test (npm test). The section index of the long footer pages.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { headingId, textOf } from "../src/lib/infoSections.js";

// Contract: textOf(node) reads the words of a heading written in JSX; headingId
// makes an address for it from those words.
describe("textOf", () => {
  it("joins text, nested elements and entities already turned into text", () => {
    const heading = ["Who ", { props: { children: "processes" } }, " it", false];

    assert.equal(textOf(heading), "Who processes it");
  });
});

describe("headingId", () => {
  for (const [title, id] of [
    ["How it’s built", "how-it-s-built"],
    ["Data & attribution", "data-attribution"],
    ["1. Acceptance", "1-acceptance"],
    ["  What's next?  ", "what-s-next"],
  ]) {
    it(`turns "${title}" into ${id}`, () => {
      assert.equal(headingId(title), id);
    });
  }
});
