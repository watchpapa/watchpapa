import { isValidTimeZone, todayInZone } from "../time/dates.js";
import { computeStreaks } from "./streaks.js";

export const DEFAULT_TIME_ZONE = "Europe/Berlin";

function resolveTimeZone(storedTimeZone) {
  return isValidTimeZone(storedTimeZone) ? storedTimeZone : DEFAULT_TIME_ZONE;
}

export async function getStreaks({ repo, now, userId }) {
  const timeZone = resolveTimeZone(await repo.getTimeZone(userId));
  const today = todayInZone(now(), timeZone);
  const dates = await repo.distinctWatchDates(userId);
  return { ...computeStreaks(dates, today), timeZone };
}

export async function getStreaksForViewer() {}
