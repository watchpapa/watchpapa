import { useState } from "react";
import { localDay } from "../lib/watchActivity.js";

// The viewer's day, read once: the clock must not be read while drawing.
export function useToday() {
  const [today] = useState(() => localDay(Date.now()));
  return today;
}
