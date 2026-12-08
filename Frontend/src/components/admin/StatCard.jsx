import { cn } from "../../lib/cn.js";

// One figure under a rule; `accent` marks the headline ones with the heavy rule.
export function StatCard({ label, value, sub, accent = false, tone, className }) {
  return (
    <div className={cn("border-t pt-2", accent ? "border-t-2 border-ink" : "border-border-strong", className)}>
      <p className={cn("text-3xl font-black tabular-nums", tone ?? "text-white")}>{value}</p>
      <p className="text-xs text-text-muted">{label}</p>
      {sub && <p className="text-xs text-text-muted">{sub}</p>}
    </div>
  );
}

export function StatGrid({ children, className }) {
  return <div className={cn("grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-4", className)}>{children}</div>;
}

export default StatCard;
