import { Hono } from "hono";
import { NOT_FOUND } from "../httpStatus.js";

const UUID_FORMAT =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One answer for every "no": an invalid id, a private profile, a block, an unknown profile.
// They share this function so they can never differ, and nobody can tell them apart.
function notFound(c) {
  return c.json({ error: "Not found" }, NOT_FOUND);
}

// Auth and the loading of the streaks are passed in, so the route can be tested without a
// database and without a real login (see test/insightsRoutes.test.js).
export function createInsightsRoutes({ auth, loadStreaks }) {
  const routes = new Hono();

  routes.get("/streaks/:profileId", auth, async (c) => {
    const profileId = c.req.param("profileId");
    if (!UUID_FORMAT.test(profileId)) {
      return notFound(c);
    }

    // Lower case, because the id in the token is: the service compares the two as text.
    const streaks = await loadStreaks(c, {
      viewerId: c.get("user").id,
      profileId: profileId.toLowerCase(),
    });
    if (streaks === null) {
      return notFound(c);
    }
    return c.json(streaks);
  });

  return routes;
}
