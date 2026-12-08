import { Link } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import DayRow from "../../components/ui/DayRow.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import LoadMoreButton from "../../components/ui/LoadMoreButton.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import PosterThumb from "../../components/home/PosterThumb.jsx";
import { useActivityFeed } from "../../features/observe/hooks/useActivityFeed.js";
import { HeartDisplay } from "../../components/rating/HeartDisplay.jsx";
import { groupByDay, localDay } from "../../lib/watchActivity.js";
import { FilmIcon, TvIcon } from "../../components/icons/index.jsx";

const TYPE_LABELS = { movie: "Movie", show: "Show", season: "Season", episode: "Episode" };

function entityLink(item) {
  switch (item.media_type) {
    case "movie": return `/movies/${item.tmdbId}`;
    case "show": return `/shows/${item.showId}`;
    case "season": return `/shows/${item.showId}/seasons/${item.seasonNumber}`;
    case "episode": return `/shows/${item.showId}/seasons/${item.seasonNumber}/episodes/${item.episodeNumber}`;
    default: return "/";
  }
}

// One rating by someone you observe.
function FeedRow({ item }) {
  const to = entityLink(item);
  const Fallback = item.media_type === "movie" ? FilmIcon : TvIcon;
  return (
    <li className="flex gap-4 py-3">
      <Link to={to} tabIndex={-1} aria-hidden>
        <PosterThumb posterPath={item.poster_path} nsfw={item.nsfw} className="h-[84px] w-14" fallback={<Fallback size={16} />} />
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={to} className="line-clamp-2 font-bold leading-snug text-white underline-offset-4 hover:underline">{item.title ?? "…"}</Link>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-text-muted">
          <Link to={`/u/${item.username}`} className="font-semibold text-white underline-offset-4 hover:underline">{item.username}</Link>
          <span>{TYPE_LABELS[item.media_type]}</span>
        </p>
        <span className="mt-1.5 flex items-center gap-2">
          <HeartDisplay value={item.value} size="sm" />
          <span className="text-sm font-bold tabular-nums text-white">{item.value}/10</span>
        </span>
      </div>
    </li>
  );
}

function ActivityFeedPage({ session, showAdult }) {
  const { items, loading, hasMore, loadMore } = useActivityFeed(session, showAdult);
  const days = groupByDay(items.map((item) => ({ ...item, date: localDay(item.rated_at) })), []);

  return (
    <AppLayout session={session} breadcrumbs={[{ label: "Activity" }]}>
      <PageHead title="Activity" description="Recent ratings from people you observe." path="/feed" noindex />
      <PageContainer width="reading">
        <PageHeader title="Activity" subtitle="Recent ratings from people you observe." size="lg" ruled actions={<Button to="/users" variant="outline" size="sm">Find people</Button>} />
        {loading && items.length === 0 && [1, 2, 3, 4].map((i) => <Skeleton key={i} className="my-3 h-[84px]" />)}
        {!loading && items.length === 0 && (
          <EmptyState compact title="Nothing here yet" description="Observe people to see their ratings here." />
        )}
        {items.length > 0 && (
          <>
            <ol>
              {days.map((day) => (
                <DayRow key={day.date} date={day.date}>
                  {day.entries.map((item) => <FeedRow key={item.rating_id} item={item} />)}
                </DayRow>
              ))}
            </ol>
            <LoadMoreButton onClick={loadMore} loading={loading} hasMore={hasMore} className="pt-6" />
          </>
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default ActivityFeedPage;
