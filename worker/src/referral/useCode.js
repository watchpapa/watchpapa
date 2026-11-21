import { withSql } from "../db.js";
import { createReferralRepo } from "./repo.js";
import { useReferralCode } from "./service.js";

// The real wiring of the referral rules: a database connection for this request, the repo on
// top of it, and the service on top of that. It has no test of its own (like loadStreaks.js):
// the rules are tested through the service, the answers through the route.
export function useReferralCodeFromDatabase(c, { userId, code }) {
  return withSql(c, (sql) =>
    useReferralCode({ repo: createReferralRepo(sql), userId, code }),
  );
}
