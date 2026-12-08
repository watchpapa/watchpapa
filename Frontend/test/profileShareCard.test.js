// node --test (npm test). What the profile share card says and where its posters go.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cardFigures, posterLayout, ratingBars, tasteRows } from "../src/lib/profileShareCard.js";

const ratings = { total: 128, avg: 7.4, movieCount: 90, showCount: 30 };
const labelled = (rows) => rows.map(({ label, value }) => [label, value]);

// Contract: cardFigures(basic) lists the numbers of the card. Someone with no
// ratings, or whose ratings the viewer cannot see, gets none rather than zeros.
describe("cardFigures", () => {
  it("lists ratings, average, movies and shows", () => {
    assert.deepEqual(labelled(cardFigures(ratings)), [
      ["ratings", "128"],
      ["average of 10", "7.4"],
      ["movies", "90"],
      ["shows", "30"],
    ]);
  });

  for (const [given, basic] of [["no ratings", { total: 0, avg: null }], ["nothing loaded", null]]) {
    it(`is empty with ${given}`, () => {
      assert.deepEqual(cardFigures(basic), []);
    });
  }

  it("uses the singular for one", () => {
    const labels = cardFigures({ total: 1, avg: 8, movieCount: 1, showCount: 0 }).map((f) => f.label);

    assert.deepEqual(labels, ["rating", "average of 10", "movie", "shows"]);
  });
});

// Contract: tasteRows(genreStats, decadeStats) names the top three genres and the
// decade rated most. Plans without a breakdown pass null and get no row for it.
describe("tasteRows", () => {
  const genres = ["Drama", "Thriller", "Comedy", "Horror"].map((genre_name, i) => ({ genre_name, rating_count: 9 - i }));
  const decades = [
    { decade: 1990, count: 3 },
    { decade: 2010, count: 8 },
    { decade: 2020, count: 5 },
  ];

  it("names three genres and the busiest decade", () => {
    assert.deepEqual(labelled(tasteRows(genres, decades)), [
      ["Top genres", "Drama, Thriller, Comedy"],
      ["Top decade", "2010s"],
    ]);
  });

  it("takes the newer of two decades rated equally often", () => {
    const tied = [
      { decade: 1990, count: 4 },
      { decade: 2020, count: 4 },
    ];

    assert.deepEqual(labelled(tasteRows(null, tied)), [["Top decade", "2020s"]]);
  });

  it("is empty without a breakdown", () => {
    assert.deepEqual(tasteRows(null, []), []);
  });
});

// Contract: posterLayout places 1 to 5 favourite posters, all 2:3, without
// overlap, inside maxWidth by maxHeight, as large as the two allow.
describe("posterLayout", () => {
  const box = { maxWidth: 936, maxHeight: 1100, gap: 20 };
  const arrangements = ["story", "square"].flatMap((format) => [1, 2, 3, 4, 5].map((count) => ({ format, count })));

  const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const near = (a, b) => Math.abs(a - b) < 0.01;

  for (const { format, count } of arrangements) {
    it(`fits ${count} posters in a ${format} card`, () => {
      const { width, height, slots } = posterLayout({ ...box, count, format });

      assert.equal(slots.length, count);
      assert.ok(width <= box.maxWidth + 0.01 && height <= box.maxHeight + 0.01);
      assert.ok(near(width, box.maxWidth) || near(height, box.maxHeight), "touches one side of the box");
      for (const [index, slot] of slots.entries()) {
        assert.ok(near(slot.height, slot.width * 1.5), "keeps the poster's shape");
        assert.ok(slot.x >= -0.01 && slot.x + slot.width <= width + 0.01);
        assert.ok(slot.y >= -0.01 && slot.y + slot.height <= height + 0.01);
        assert.ok(slots.slice(index + 1).every((other) => !overlaps(slot, other)));
      }
    });
  }

  it("sets the first of five larger than the rest on a square card", () => {
    const [first, ...rest] = posterLayout({ ...box, count: 5, format: "square" }).slots;

    assert.ok(rest.every((slot) => first.width > slot.width * 1.9));
  });

  for (const [given, input] of [
    ["no posters", { count: 0, format: "story" }],
    ["six posters", { count: 6, format: "story" }],
    ["an unknown format", { count: 3, format: "wide" }],
  ]) {
    it(`rejects ${given}`, () => {
      assert.throws(() => posterLayout({ ...box, ...input }), RangeError);
    });
  }
});

// Contract: ratingBars(histogram) gives one bar for each score from 1 to 10, as
// tall as its share of the most common score. No ratings give no bars.
describe("ratingBars", () => {
  it("measures every score against the most common one", () => {
    const bars = ratingBars({ 7: 4, 9: 1 });

    assert.deepEqual(
      bars.map((bar) => bar.share),
      [0, 0, 0, 0, 0, 0, 1, 0, 0.25, 0],
    );
    assert.deepEqual([bars[0].score, bars[9].score], [1, 10]);
  });

  it("is empty without ratings", () => {
    assert.deepEqual(ratingBars({}), []);
  });
});
