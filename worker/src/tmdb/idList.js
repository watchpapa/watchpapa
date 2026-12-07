// TMDB writes a list of ids as "8|337". Unreadable entries become NaN, which the
// caller's own filter drops.
export function parseIdList(raw) {
  return raw.split("|").map((id) => Number.parseInt(id, 10));
}
