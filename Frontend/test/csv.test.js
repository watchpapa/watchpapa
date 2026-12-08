// node --test (npm test). Reading and writing CSV.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { csvLine, parseCsv } from "../src/lib/csv.js";

// Contract: parseCsv(text) gives one object per record, keyed by the header line. A
// quoted field may hold commas, quotes (doubled) and line breaks. Blank lines are
// skipped. csvLine(values) writes a record that parseCsv reads back.
describe("parseCsv", () => {
  it("reads records by their header", () => {
    assert.deepEqual(parseCsv("Name,Year\nAlien,1979\r\n\nHeat,1995\n"), [
      { Name: "Alien", Year: "1979" },
      { Name: "Heat", Year: "1995" },
    ]);
  });

  it("keeps commas, quotes and line breaks inside quotes", () => {
    assert.deepEqual(parseCsv('Name,Year\n"Oh, ""Brother""\nwhere",2000'), [
      { Name: 'Oh, "Brother"\nwhere', Year: "2000" },
    ]);
  });

  it("fills a missing field with nothing", () => {
    assert.deepEqual(parseCsv("Name,Year\nAlien"), [{ Name: "Alien", Year: "" }]);
  });

  it("finds nothing under a header alone", () => {
    assert.deepEqual(parseCsv("Name,Year\n"), []);
  });
});

describe("csvLine", () => {
  it("quotes what needs it", () => {
    assert.equal(csvLine(["a,b", 'c"d', "e\nf", null, 0]), '"a,b","c""d","e\nf",,0');
  });
});
