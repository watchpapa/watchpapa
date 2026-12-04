import { cn } from "../../lib/cn.js";
import { flameLevel } from "../../lib/streakFlame.js";
import { StreakFlame } from "./StreakFlame.jsx";

// Current and longest watch streak of a profile. The test ids and the text "Day streak" are read by
// the E2E test (worker/test/e2e/streak.e2e.test.js): keep them when restyling.
export function StreakStat({ streak, className }) {
  const isLit = flameLevel(streak.current).name !== "cold";

  return (
    <div className={cn("flex items-center gap-4 px-4 py-3 sm:px-6", isLit && "bg-gradient-to-r from-fire/20 to-fire/5", className)}>
      <StreakFlame days={streak.current} />
      <div className="min-w-0 leading-tight">
        <p className="flex items-baseline gap-1.5">
          <span data-testid="streak-current" className="text-4xl font-extrabold tabular-nums text-text-strong">
            {streak.current}
          </span>
          <span className="text-sm font-semibold text-text">Day streak</span>
        </p>
        <p className="mt-0.5 text-xs text-text-muted">
          Best <span data-testid="streak-longest" className="tabular-nums">{streak.longest}</span>
        </p>
      </div>
    </div>
  );
}
