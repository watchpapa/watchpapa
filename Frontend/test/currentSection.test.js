// node --test (npm test). Which section the index beside a long page marks.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { currentSection } from "../src/lib/currentSection.js";

// Three sections 500px apart, in an 800px window, `scrolled` pixels down a page
// that ends `remaining` pixels further.
const view = ({ scrolled = 0, remaining = 2000, jumpedTo = null } = {}) => ({
  sections: [
    { id: "profile", top: 200 - scrolled },
    { id: "privacy", top: 700 - scrolled },
    { id: "account", top: 1200 - scrolled },
  ],
  viewportHeight: 800,
  remaining,
  jumpedTo,
});

// Contract: currentSection({sections, viewportHeight, remaining, jumpedTo})
// gives the id of the last section whose top has reached the reading line near
// the top of the window. Over the last screen of the page the line moves down,
// so the sections that can never get that high are marked too. A section jumped
// to stays marked while it is on screen. No sections give null.
describe("currentSection", () => {
  for (const [name, state, id] of [
    ["at the top", {}, "profile"],
    ["past the second heading", { scrolled: 600 }, "privacy"],
    ["past the third", { scrolled: 1100 }, "account"],
    ["at the end of the page", { scrolled: 500, remaining: 0 }, "account"],
    ["shortly before the end", { scrolled: 300, remaining: 300 }, "privacy"],
  ]) {
    it(`marks ${id} ${name}`, () => {
      assert.equal(currentSection(view(state)), id);
    });
  }

  it("keeps the section jumped to while it is on screen", () => {
    assert.equal(currentSection(view({ scrolled: 500, remaining: 0, jumpedTo: "privacy" })), "privacy");
  });

  it("forgets the section jumped to once it has left the screen", () => {
    assert.equal(currentSection(view({ scrolled: 1100, jumpedTo: "profile" })), "account");
  });

  it("marks nothing before the sections are there", () => {
    assert.equal(currentSection({ sections: [], viewportHeight: 800, remaining: 0, jumpedTo: null }), null);
  });
});
