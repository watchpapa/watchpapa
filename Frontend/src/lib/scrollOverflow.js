// Whether a scrolling box has content below what it shows.
export function hasContentBelow(box) {
  if (!box) return false;
  // One pixel of slack: zoomed screens report fractional scroll positions.
  return box.scrollHeight - box.scrollTop - box.clientHeight > 1;
}
