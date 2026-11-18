import { describe } from "node:test";

// Contract for createInsightsRepo(sql) — decided 2026-11-18:
// - getTimeZone(userId) returns the user's profile.timezone, or null when the profile does not exist
// - distinctWatchDates(userId) returns each date the user logged at least once, as YYYY-MM-DD text, never as Date objects, in no particular order
// - several logs on one day count once, and another user's logs are never included
// - getVisibilityFacts(viewerId, profileId) returns { exists, isPrivate, isBlocked }
// - exists is false for an unknown profile, and isPrivate and isBlocked are then false
// - isBlocked is true when either of the two users has blocked the other
// - the repo decides nothing: who may see what is the service's rule

describe.todo("createInsightsRepo");
