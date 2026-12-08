import { useState } from "react";
import { Link } from "react-router-dom";
import { useSearchParamState } from "../../hooks/index.js";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import PillTabs from "../../components/ui/PillTabs.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import { OverLimitBanner } from "../../components/ui/OverLimitBanner.jsx";
import { useFollows } from "../../features/follows/hooks/useFollows.js";
import { useCurrentUser } from "../../features/profile/CurrentUserContext.jsx";
import PosterThumb from "../../components/home/PosterThumb.jsx";
import { FOLLOW_LIMITS, followUsage } from "../../lib/followLimits.js";
import { movieLifecycleLabel, showStatusInfo } from "../../lib/followGate.js";
import { FilmIcon, HeartIcon, TvIcon, XIcon } from "../../components/icons/index.jsx";

const FOLLOW_GRID = "grid grid-cols-1 gap-x-8 lg:grid-cols-2 2xl:grid-cols-3";

function FollowRow({ title, poster, nsfw, year, to, onUnfollow, unfollowing, status, fallback }) {
  return (
    <li className="flex items-center gap-4 border-b border-border py-3">
      <Link to={to} tabIndex={-1} aria-hidden="true">
        <PosterThumb posterPath={poster} nsfw={nsfw} className="h-[84px] w-14" fallback={fallback} />
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={to} className="line-clamp-2 font-bold leading-snug text-white underline-offset-4 hover:underline">{title}</Link>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-text-muted">
          {year && <span>{year}</span>}
          {status && <span className={`inline-block font-bold first-letter:capitalize ${status.color}`}>{status.text}</span>}
        </p>
      </div>
      <Button variant="outline" size="sm" icon={XIcon} onClick={onUnfollow} loading={unfollowing} className="hover:border-red-600 hover:text-red-300" aria-label={`Unfollow ${title}`}>
        <span className="hidden sm:inline">Unfollow</span>
      </Button>
    </li>
  );
}

function FollowsPage({ session }) {
  const { shows, movies, loading, unfollowShow, unfollowMovie } = useFollows(session);
  const { tier } = useCurrentUser();
  const [tab, setTab] = useSearchParamState("tab", "shows");
  const [unfollowing, setUnfollowing] = useState(new Set());

  const wrap = (fn) => async (id) => {
    setUnfollowing((prev) => new Set(prev).add(id));
    await fn(id);
    setUnfollowing((prev) => { const n = new Set(prev); n.delete(id); return n; });
  };
  const handleUnfollowShow = wrap(unfollowShow);
  const handleUnfollowMovie = wrap(unfollowMovie);

  const limits = FOLLOW_LIMITS[tier] ?? FOLLOW_LIMITS.free;
  const isCombined = limits.type === "combined";
  const totalFollows = shows.length + movies.length;
  const showsOver = limits.type === "separate" && shows.length > limits.shows;
  const moviesOver = limits.type === "separate" && movies.length > limits.movies;
  const combinedOver = isCombined && totalFollows > limits.total;
  const isOverFollowLimit = limits.type !== "unlimited" && (showsOver || moviesOver || combinedOver);

  const list = tab === "shows" ? shows : movies;

  return (
    <AppLayout session={session}>
      <PageHead title="Follows — watchpapa" path="/follows" noindex />
      <PageContainer width="wide">
        <PageHeader
          title="Follows"
          subtitle={
            <span className="flex flex-wrap gap-x-4">
              {followUsage(limits, shows.length, movies.length).map((line) => <span key={line}>{line}</span>)}
            </span>
          }
          badge={isOverFollowLimit ? <span className="ml-2 text-sm font-semibold text-amber-400">over limit</span> : null}
          size="lg"
          ruled
          className="pb-0"
        >
          <PillTabs
            aria-label="Follow type"
            className="border-b-0"
            tabs={[
              { value: "shows", label: "Shows", count: shows.length },
              { value: "movies", label: "Movies", count: movies.length },
            ]}
            value={tab}
            onChange={setTab}
          />
        </PageHeader>

        {isOverFollowLimit && (
          <>
            {combinedOver && <OverLimitBanner type="follows" current={totalFollows} limit={limits.total} tier={tier} />}
            {showsOver && <OverLimitBanner type="follows" current={shows.length} limit={limits.shows} tier={tier} />}
            {moviesOver && <OverLimitBanner type="follows" current={movies.length} limit={limits.movies} tier={tier} />}
          </>
        )}

        {loading ? (
          <div className={FOLLOW_GRID}>{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="my-3 h-[84px]" />)}</div>
        ) : list.length === 0 ? (
          <EmptyState
            icon={HeartIcon}
            title={tab === "shows" ? "No followed shows" : "No followed movies"}
            description="Follow upcoming titles to see their release dates on the Releases Radar."
            action={<Button to={tab === "shows" ? "/shows" : "/movies"} variant="secondary" size="sm">Browse {tab}</Button>}
          />
        ) : (
          <ul className={FOLLOW_GRID}>
            {tab === "shows"
              ? shows.map((row) => (
                  <FollowRow key={row.show_id} title={row.show?.name ?? "Unknown"} poster={row.show?.poster_path} nsfw={row.show?.nsfw} year={row.show?.first_air_date?.slice(0, 4)} to={`/shows/${row.show_id}`} onUnfollow={() => handleUnfollowShow(row.show_id)} unfollowing={unfollowing.has(row.show_id)} status={showStatusInfo(row.show?.status)} fallback={<TvIcon size={14} />} />
                ))
              : movies.map((row) => (
                  <FollowRow key={row.movie_id} title={row.movie?.title ?? "Unknown"} poster={row.movie?.poster_path} nsfw={row.movie?.nsfw} year={row.movie?.release_date?.slice(0, 4)} to={`/movies/${row.movie_id}`} onUnfollow={() => handleUnfollowMovie(row.movie_id)} unfollowing={unfollowing.has(row.movie_id)} status={row.movie ? movieLifecycleLabel(row.movie) : null} fallback={<FilmIcon size={14} />} />
                ))}
          </ul>
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default FollowsPage;
