// Names of the subscription tiers, shared by the account menu, profile header and
// Settings → Plan.
export const TIER_LABELS = {
  free: "Free",
  premium: "Premium",
  pro: "Pro",
  pro_plus: "Pro+",
  god: "God",
};

export function tierLabel(tier) {
  return TIER_LABELS[tier] ?? tier ?? "Free";
}
