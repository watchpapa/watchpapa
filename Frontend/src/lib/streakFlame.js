// How big the streak flame is, by the number of days. The first level that fits wins, so the list runs
// from the longest streak down; 0 days is a cold ember, not a flame. `box` is the size of the drawing.
const FLAME_LEVELS = [
  { name: "blazing", minDays: 30, box: "h-16 w-12" },
  { name: "burning", minDays: 7, box: "h-14 w-11" },
  { name: "lit", minDays: 3, box: "h-12 w-9" },
  { name: "spark", minDays: 1, box: "h-10 w-7" },
  { name: "cold", minDays: 0, box: "h-8 w-6" },
];

export function flameLevel(days) {
  return FLAME_LEVELS.find((level) => days >= level.minDays) ?? FLAME_LEVELS[FLAME_LEVELS.length - 1];
}
