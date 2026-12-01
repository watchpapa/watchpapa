import { isValidDateStr, isValidTimeZone, todayInZone } from "../time/dates.js";
import { computeStreaks } from "./streaks.js";

export const DEFAULT_TIME_ZONE = "Europe/Berlin";

function resolveTimeZone(storedTimeZone) {
  return isValidTimeZone(storedTimeZone) ? storedTimeZone : DEFAULT_TIME_ZONE;
}

export async function getStreaks({ repo, now, userId }) {
  const timeZone = resolveTimeZone(await repo.getTimeZone(userId));
  const today = todayInZone(now(), timeZone);
  const storedDates = await repo.distinctWatchDates(userId);
  // watch_log has no CHECK on watched_at, so a row can hold a date the date core refuses (year 0050,
  // year 10000). computeStreaks would throw for it and the whole endpoint would answer 500;
  // leaving the odd row out keeps every other day counting.
  const dates = storedDates.filter(isValidDateStr);
  return { ...computeStreaks(dates, today), timeZone };
}

// The visibility rule for somebody else's streak. Deliberately stricter than the rule for
// ratings (migration 020, can_view_ratings): accepted observers of a private profile do not
// get the streak, only a public profile shows it, and a block in either direction hides it.
function isVisibleToOthers({ exists, isPrivate, isBlocked }) {
  return exists && !isPrivate && !isBlocked;
}

// null means "not allowed" and "does not exist" alike, so the caller cannot tell them apart.
// Precondition: viewerId and profileId are compared as text, so both must be written the same way.
// The route lower-cases the profile id because the id in the token is lower case (routes/insights.js).
export async function getStreaksForViewer({ repo, now, viewerId, profileId }) {
  const isOwnProfile = viewerId === profileId;
  if (!isOwnProfile) {
    const facts = await repo.getVisibilityFacts(viewerId, profileId);
    if (!isVisibleToOthers(facts)) {
      return null;
    }
  }
  return getStreaks({ repo, now, userId: profileId });
}
