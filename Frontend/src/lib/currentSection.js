// Which section of a long page is being read.

// How far under the top of the window a heading counts as reached: the sticky
// header and the room a jump leaves above its target.
const READING_LINE = 128;

// sections: [{ id, top }] in page order, `top` measured from the top of the window.
export function currentSection({ sections, viewportHeight, remaining, jumpedTo }) {
  const target = sections.find((section) => section.id === jumpedTo);
  if (target && target.top >= 0 && target.top < viewportHeight) return target.id;

  const line = READING_LINE + Math.max(0, viewportHeight - READING_LINE - remaining);
  const reached = sections.filter((section) => section.top <= line);
  return (reached.at(-1) ?? sections[0])?.id ?? null;
}
