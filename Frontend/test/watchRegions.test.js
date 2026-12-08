// node --test (npm test). Which country "Where to watch" shows, and how it is named.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { shownRegion, soleRegionNote } from "../src/lib/watchRegions.js";

const NAMES = { DE: "Germany", PL: "Poland", US: "United States" };
const nameOf = (code) => NAMES[code] ?? code;

// Contract: shownRegion(picked, chosen, available) is one of the chosen countries that has
// the title, or any that has it when none does. A pick outside those is dropped.
describe("shownRegion", () => {
  for (const [what, picked, chosen, available, expected] of [
    ["the first chosen country that has the title", null, ["DE", "PL"], ["AD", "PL"], "PL"],
    ["the country that was picked", "PL", ["DE", "PL"], ["DE", "PL"], "PL"],
    // A country shown before the settings had loaded.
    ["a chosen country in place of an earlier one", "AD", ["PL"], ["AD", "PL"], "PL"],
    ["any picked country when no chosen one has it", "US", [], ["AD", "US"], "US"],
    ["nothing when no country has the title", null, ["PL"], [], null],
  ]) {
    it(`shows ${what}`, () => {
      assert.equal(shownRegion(picked, chosen, available), expected);
    });
  }
});

// Contract: soleRegionNote(chosen, available, nameOf) is a sentence only when exactly one
// chosen country has the title. It names that one and the chosen ones without it.
describe("soleRegionNote", () => {
  for (const [chosen, available, note] of [
    [["PL"], ["PL", "US"], "Showing Poland."],
    [["DE", "PL"], ["PL"], "Showing Poland. Not available in Germany."],
    [["DE", "PL", "US"], ["PL"], "Showing Poland. Not available in Germany or United States."],
  ]) {
    it(`says "${note}"`, () => {
      assert.equal(soleRegionNote(chosen, available, nameOf), note);
    });
  }

  for (const [when, chosen] of [
    ["two chosen countries have it", ["DE", "PL"]],
    ["no chosen country has it", ["US"]],
    ["no country is chosen", []],
  ]) {
    it(`says nothing when ${when}`, () => {
      assert.equal(soleRegionNote(chosen, ["DE", "PL"], nameOf), null);
    });
  }
});
