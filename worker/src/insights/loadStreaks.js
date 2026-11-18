import { withSql } from "../db.js";
import { createInsightsRepo } from "./repo.js";
import { getStreaksForViewer } from "./service.js";

// The real loadStreaks of the streaks route: one database connection for the request,
// the real clock, and the visibility rule of the service. It only joins the parts together.
export function loadStreaksFromDatabase(c, { viewerId, profileId }) {
  return withSql(c, (sql) =>
    getStreaksForViewer({
      repo: createInsightsRepo(sql),
      now: () => new Date(),
      viewerId,
      profileId,
    }),
  );
}
