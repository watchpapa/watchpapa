import { cn } from "../../lib/cn.js";

// Rounded down, so 100% only ever means all of it.
const percentOf = (watched, total) => Math.floor((watched / total) * 100);

export function ProgressBar({ watched, total, label, className }) {
  return (
    <span role="progressbar" aria-label={label} aria-valuenow={watched} aria-valuemin={0} aria-valuemax={total} className={cn("block bg-surface-3", className)}>
      <span className="block h-full bg-ink" style={{ width: `${percentOf(watched, total)}%` }} />
    </span>
  );
}

// "12 of 24 episodes watched" over its bar.
export default function WatchProgress({ watched, total, className }) {
  return (
    <div className={className}>
      <p className="mb-1.5 flex items-baseline justify-between gap-3 text-sm text-text-muted">
        <span>
          <span className="font-semibold text-white">{watched}</span> of {total} episodes watched
        </span>
        <span className="tabular-nums">{percentOf(watched, total)}%</span>
      </p>
      <ProgressBar watched={watched} total={total} label="Episodes watched" className="h-2" />
    </div>
  );
}
