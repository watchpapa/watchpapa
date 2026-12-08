// Notifications arrive together, each morning where the person is.

import { addDays, todayInZone } from "../time/dates.js";

const DELIVERY_HOUR = 8;

// How far the zone's wall clock is ahead of UTC at that instant.
function offsetMs(instant, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const partOf = (type) => Number(parts.find((p) => p.type === type).value);
  const wallClock = Date.UTC(
    partOf("year"),
    partOf("month") - 1,
    partOf("day"),
    partOf("hour"),
    partOf("minute"),
    partOf("second"),
  );
  return wallClock - instant.getTime();
}

export function morningOf(day, timeZone) {
  const hour = String(DELIVERY_HOUR).padStart(2, "0");
  const asUtc = new Date(`${day}T${hour}:00:00Z`);
  // Asked twice: the clocks may change between the guess and the answer.
  const guess = new Date(asUtc - offsetMs(asUtc, timeZone));
  return new Date(asUtc - offsetMs(guess, timeZone));
}

export function nextMorning(now, timeZone) {
  const today = todayInZone(now, timeZone);
  const morning = morningOf(today, timeZone);
  return morning > now ? morning : morningOf(addDays(today, 1), timeZone);
}
