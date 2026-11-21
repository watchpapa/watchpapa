import { withSql } from "../db.js";
import { createReferralRepo } from "./repo.js";
import { useReferralCode } from "./service.js";

// The real wiring of the referral rules: a database connection for this request, the repo on
// top of it, and the service on top of that. The rules are tested through the service and the
// answers through the route; this function is tested end to end on a real database in
// test/db/glue.test.js.
export function useReferralCodeFromDatabase(c, { userId, code }) {
  return withSql(c, (sql) =>
    useReferralCode({ repo: createReferralRepo(sql), userId, code }),
  );
}
