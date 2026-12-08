// What the profile share card says and where its posters go. The drawing is in
// components/profile/generateProfileShareCard.js.

const POSTER_RATIO = 1.5; // height of a 2:3 poster for each unit of width
const GENRES_NAMED = 3;
const SCORES = 10; // ratings run from 1 to 10

const counted = (count, one, many) => ({ value: String(count), label: count === 1 ? one : many });

export function cardFigures(basic) {
  if (!basic?.total) return [];
  return [
    counted(basic.total, "rating", "ratings"),
    { value: String(basic.avg), label: "average of 10" },
    counted(basic.movieCount, "movie", "movies"),
    counted(basic.showCount, "show", "shows"),
  ];
}

export function tasteRows(genreStats, decadeStats) {
  const rows = [];
  if (genreStats?.length) {
    const names = genreStats.slice(0, GENRES_NAMED).map((genre) => genre.genre_name);
    rows.push({ label: "Top genres", value: names.join(", ") });
  }
  if (decadeStats?.length) {
    const [top] = [...decadeStats].sort((a, b) => b.count - a.count || b.decade - a.decade);
    rows.push({ label: "Top decade", value: `${top.decade}s` });
  }
  return rows;
}

export function ratingBars(histogram = {}) {
  const counts = Array.from({ length: SCORES }, (_, index) => histogram[index + 1] ?? 0);
  const most = Math.max(...counts);
  return most ? counts.map((count, index) => ({ score: index + 1, share: count / most })) : [];
}

// Posters in rows of the given sizes, every row as wide as the whole.
const inRows =
  (...rowSizes) =>
  (width, gap) => {
    const slots = [];
    let y = 0;
    for (const size of rowSizes) {
      const slotWidth = (width - gap * (size - 1)) / size;
      for (let index = 0; index < size; index++) {
        slots.push({ x: index * (slotWidth + gap), y, width: slotWidth, height: slotWidth * POSTER_RATIO });
      }
      y += slotWidth * POSTER_RATIO + gap;
    }
    return { height: y - gap, slots };
  };

// One large poster, then columns of two small ones that end level with it.
const leadAndColumns = (columns) => (width, gap) => {
  // The large poster is as tall as two small ones and the gap between them.
  const leadExtra = gap / POSTER_RATIO;
  const small = (width - leadExtra - gap * columns) / (2 + columns);
  const lead = 2 * small + leadExtra;
  const slots = [{ x: 0, y: 0, width: lead, height: lead * POSTER_RATIO }];
  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < columns; column++) {
      slots.push({
        x: lead + gap + column * (small + gap),
        y: row * (small * POSTER_RATIO + gap),
        width: small,
        height: small * POSTER_RATIO,
      });
    }
  }
  return { height: lead * POSTER_RATIO, slots };
};

// Indexed by the number of posters less one.
const ARRANGEMENTS = {
  story: [inRows(1), inRows(2), leadAndColumns(1), inRows(2, 2), inRows(2, 3)],
  square: [inRows(1), inRows(2), inRows(3), inRows(4), leadAndColumns(2)],
};

export function posterLayout({ count, format, maxWidth, maxHeight, gap }) {
  const arrange = ARRANGEMENTS[format]?.[count - 1];
  if (!arrange) throw new RangeError(`No arrangement of ${count} posters on a ${format} card`);

  // Height grows in a straight line with width, so two samples give the widest fit.
  const base = arrange(0, gap).height;
  const heightPerWidth = arrange(1, gap).height - base;
  const width = Math.min(maxWidth, (maxHeight - base) / heightPerWidth);
  return { width, ...arrange(width, gap) };
}
