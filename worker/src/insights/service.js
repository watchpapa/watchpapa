import { isValidTimeZone, todayInZone } from "../time/dates.js";
import { computeStreaks } from "./streaks.js";

export const DEFAULT_TIME_ZONE = "Europe/Berlin";

export async function getStreaks({ repo, now, userId }) {
  const storedTimeZone = await repo.getTimeZone(userId);
  let timeZone = storedTimeZone;
  if (!timeZone || !isValidTimeZone(timeZone)) {
    timeZone = DEFAULT_TIME_ZONE;
  }
  const today = todayInZone(now(), timeZone);
  const dates = await repo.distinctWatchDates(userId);
  const streaks = computeStreaks(dates, today);
  return {
    current: streaks.current,
    longest: streaks.longest,
    lastWatchedOn: streaks.lastWatchedOn,
    timeZone: timeZone,
  };
}
