export const PAID_TIERS = new Set(["premium", "pro", "pro_plus"]);
export const PAID_TIER_ERROR = "tier must be premium, pro, or pro_plus";

// What an admin may set a user to. Setting "free" removes the subscription.
export const ASSIGNABLE_TIERS = new Set(["free", ...PAID_TIERS, "god"]);

export const DURATION_ERROR = "durationDays must be a positive integer or null";

// Nothing means "for ever" (null). Anything else that is not a positive whole
// number is NaN.
export function parseDurationDays(value) {
  if ((value ?? "") === "") {
    return null;
  }
  const days = Number.parseInt(value, 10);
  return Number.isInteger(days) && days >= 1 ? days : NaN;
}
