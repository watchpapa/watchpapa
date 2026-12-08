import { Link } from "react-router-dom";

// Shows a dismissable warning when a user has more follows or watchlists than their current tier allows.
// Hides automatically when the user drops back under the limit (no persistent dismiss needed).
export function OverLimitBanner({ type, current, limit, tier }) {
  if (!limit || current <= limit) return null;
  const over = current - limit;
  const isFollow = type === "follows";

  return (
    <div className="mb-4 border-y border-amber-800 py-3">
      <p className="text-sm font-semibold text-amber-300">
        {isFollow
          ? `You have ${current} follow${current !== 1 ? "s" : ""}; your ${formatTier(tier)} plan allows ${limit}`
          : `You have ${current} watchlist${current !== 1 ? "s" : ""}; your ${formatTier(tier)} plan allows ${limit}`}
      </p>
      <p className="mt-0.5 text-xs text-amber-400">
        Remove {over} {isFollow ? (over === 1 ? "follow" : "follows") : (over === 1 ? "watchlist" : "watchlists")} or upgrade to add more.
      </p>
      <div className="mt-2 flex gap-3">
        <Link
          to="/subscription"
          className="text-xs font-semibold text-amber-300 transition hover:text-white"
        >
          Upgrade plan
        </Link>
        {isFollow && (
          <Link
            to="/follows"
            className="text-xs text-amber-400 transition hover:text-amber-300"
          >
            Manage follows
          </Link>
        )}
      </div>
    </div>
  );
}

function formatTier(tier) {
  const labels = { free: "Free", premium: "Premium", pro: "Pro", pro_plus: "Pro+", god: "God" };
  return labels[tier] ?? tier;
}
