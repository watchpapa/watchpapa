import { useEffect } from "react";
import { useCatalogStats } from "../../features/admin/hooks/useCatalogStats.js";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Button from "../../components/ui/Button.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import { StatCard, StatGrid } from "../../components/admin/StatCard.jsx";
import { RefreshIcon } from "../../components/icons/index.jsx";

const n = (v) => (v ?? 0).toLocaleString();

function CatalogStatsPage() {
  const { stats, loading, error, refresh } = useCatalogStats();
  useEffect(() => { refresh(); }, [refresh]);
  const a = stats?.activity;

  return (
    <div>
      <PageHeader ruled title="Catalog stats" subtitle="User activity row counts (content is served live from TMDB)" actions={<Button variant="secondary" size="sm" icon={RefreshIcon} onClick={refresh} loading={loading}>Refresh</Button>} />
      {error && <ErrorNote className="mb-4" onRetry={refresh}>{error}</ErrorNote>}
      {loading && !stats && <StatGrid>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</StatGrid>}
      {stats && a && (
        <div className="space-y-8">
          <StatGrid className="sm:grid-cols-3 lg:grid-cols-3">
            <StatCard label="Profiles" value={n(a.profiles)} accent />
            <StatCard label="Total ratings" value={n(a.ratings)} accent />
            <StatCard label="Total follows" value={n(a.followedMovies + a.followedShows)} accent />
          </StatGrid>
          <div>
            <h2 className="mb-4 text-lg font-extrabold text-white">User activity</h2>
            <StatGrid>
              <StatCard label="Ratings" value={n(a.ratings)} />
              <StatCard label="Watchlists" value={n(a.watchlists)} />
              <StatCard label="Watchlist items" value={n(a.watchlistItems)} />
              <StatCard label="Movie follows" value={n(a.followedMovies)} />
              <StatCard label="Show follows" value={n(a.followedShows)} />
              <StatCard label="Favourites" value={n(a.favourites)} />
            </StatGrid>
          </div>
        </div>
      )}
    </div>
  );
}

export default CatalogStatsPage;
