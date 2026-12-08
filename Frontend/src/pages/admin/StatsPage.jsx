import { useTierStats } from "../../features/admin/hooks/useTierStats.js";
import PageHeader from "../../components/ui/PageHeader.jsx";
import ContentPanel from "../../components/detail/ContentPanel.jsx";
import Button from "../../components/ui/Button.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import { StatCard, StatGrid } from "../../components/admin/StatCard.jsx";
import { RefreshIcon } from "../../components/icons/index.jsx";
import { tierLabel } from "../../lib/tierMeta.js";

const TIER_ORDER = ["free", "premium", "pro", "pro_plus", "god"];
function TierRow({ tier, count, total }) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <div className="flex items-center gap-3 border-b border-border py-3">
      <span className="w-16 shrink-0 text-sm font-bold text-white">{tierLabel(tier)}</span>
      <div className="h-2.5 flex-1 bg-surface-3">
        <div className="h-full bg-ink" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-28 shrink-0 text-right text-sm tabular-nums text-text-muted">
        {count.toLocaleString()}<span className="ml-1.5 text-xs">({pct.toFixed(1)}%)</span>
      </span>
    </div>
  );
}

function StatsPage() {
  const { stats, loading, error, refresh } = useTierStats();
  const tierMap = Object.fromEntries((stats?.tiers ?? []).map((t) => [t.tier, t.count]));
  const paid = stats ? stats.total - (tierMap.free ?? 0) : 0;

  return (
    <div>
      <PageHeader ruled title="Overview" subtitle="User distribution across subscription tiers" actions={<Button variant="secondary" size="sm" icon={RefreshIcon} onClick={refresh} loading={loading}>Refresh</Button>} />
      {error && <ErrorNote className="mb-4" onRetry={refresh}>{error}</ErrorNote>}
      {loading && !stats ? (
        <div className="space-y-4">
          <StatGrid>{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-sm" />)}</StatGrid>
          <Skeleton className="h-72 rounded-sm" />
        </div>
      ) : stats ? (
        <div className="space-y-4">
          <StatGrid>
            <StatCard label="Total users" value={stats.total.toLocaleString()} />
            <StatCard label="Paid / upgraded" value={paid.toLocaleString()} sub={stats.total ? `${((paid / stats.total) * 100).toFixed(1)}% of total` : undefined} />
            <StatCard label="Premium" value={(tierMap.premium ?? 0).toLocaleString()} />
            <StatCard label="Pro & Pro+" value={((tierMap.pro ?? 0) + (tierMap.pro_plus ?? 0)).toLocaleString()} />
          </StatGrid>
          <ContentPanel label="Plans" className="!mt-10">
            {TIER_ORDER.map((t) => <TierRow key={t} tier={t} count={tierMap[t] ?? 0} total={stats.total} />)}
          </ContentPanel>
        </div>
      ) : null}
    </div>
  );
}

export default StatsPage;
