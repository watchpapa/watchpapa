import { describe } from "vitest";

// Contract for GET /api/insights/streaks/:profileId — decided 2026-11-18:
// - it needs a login: the auth middleware that is passed in decides, and the viewer is c.get("user").id
// - it answers 200 with { current, longest, lastWatchedOn, timeZone } for whatever loadStreaks gives
// - it answers 404 with { error: "Not found" } when loadStreaks gives null, so a denial looks exactly like an unknown profile
// - a profileId that is not a UUID is a 404 and never reaches loadStreaks
// - an error from loadStreaks is not caught here, the global error handler answers 500

describe.todo("GET /api/insights/streaks/:profileId");
