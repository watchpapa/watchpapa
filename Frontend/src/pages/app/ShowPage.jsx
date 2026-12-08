import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import DetailPageLayout from "../../components/detail/DetailPageLayout.jsx";
import SkeletonDetailPage from "../../components/detail/SkeletonDetailPage.jsx";
import PosterCard from "../../components/detail/PosterCard.jsx";
import ContentPanel from "../../components/detail/ContentPanel.jsx";
import FollowButton from "../../components/detail/FollowButton.jsx";
import MediaActionPanel from "../../components/detail/MediaActionPanel.jsx";
import CastGrid from "../../components/detail/CastGrid.jsx";
import CrewSection from "../../components/detail/CrewSection.jsx";
import Story from "../../components/detail/Story.jsx";
import FactList from "../../components/detail/FactList.jsx";
import AuthPromptModal from "../../components/AuthPromptModal.jsx";
import { useShowData } from "../../features/show/hooks/useShowData.js";
import { showFollowBlock } from "../../lib/followGate.js";
import { useWatchLog } from "../../features/watchlist/hooks/useWatchLog.js";
import { isShowOut } from "../../lib/released.js";
import { useToday } from "../../hooks/useToday.js";
import { useShowProgress } from "../../features/watchlist/hooks/useShowProgress.js";
import { ProgressBar } from "../../components/watchlist/WatchProgress.jsx";
import CatchUpModal from "../../components/watchlist/CatchUpModal.jsx";
import WhereToWatch from "../../components/detail/WhereToWatch.jsx";
import UpgradePromptToast from "../../components/subscription/UpgradePromptToast.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import ScrollBox from "../../components/ui/ScrollBox.jsx";
import { MediaShareModal } from "../../components/detail/MediaShareModal.jsx";
import { tmdbImg } from "../../lib/tmdbImage.js";
import { tvSeriesJsonLd, breadcrumbJsonLd } from "../../lib/structuredData.js";
import CertBadge from "../../components/detail/CertBadge.jsx";
import { useRating } from "../../features/rating/hooks/useRating.js";
import { useShowCompletion } from "../../features/rating/hooks/useShowCompletion.js";
import { TvIcon } from "../../components/icons/index.jsx";

function fmt(val, fallback = "—") {
  return val ?? fallback;
}

function fmtDate(val) {
  if (!val) return "—";
  return new Date(val).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

// `progress` is given once the viewer has started the show.
function SeasonRow({ season, showId, progress }) {
  const episodeCount = season.episode_count ?? 0;
  const imgSrc = tmdbImg(season.poster_path, "w185");
  return (
    <Link
      to={`/shows/${showId}/seasons/${season.season_number}`}
      className="group flex items-center gap-4 border-b border-border py-3 transition-colors hover:bg-surface-2"
    >
      <div className="h-[72px] w-12 shrink-0 overflow-hidden rounded-sm bg-surface-3">
        {imgSrc ? (
          <img src={imgSrc} alt={season.name} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-text-faint"><TvIcon size={16} /></div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-white underline-offset-4 group-hover:underline">{season.name}</p>
        {progress?.total > 0 && (
          <ProgressBar watched={progress.watched} total={progress.total} label={`${season.name} watched`} className="mt-2 h-1.5 max-w-64" />
        )}
      </div>
      <p className="shrink-0 text-right text-sm text-text-muted">
        <span className="block">
          {progress?.total > 0 ? `${progress.watched} of ${progress.total}` : episodeCount} episode{episodeCount !== 1 ? "s" : ""}
        </span>
        {season.air_date && <span className="block">{new Date(season.air_date).getFullYear()}</span>}
      </p>
    </Link>
  );
}

function ShowPage({ session, showAdult }) {
  const today = useToday();
  const { id } = useParams();
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [isCatchingUp, setCatchingUp] = useState(false);
  const { show, genres, seasons, cast, crew, isFollowing, followLimitError, clearFollowLimitError, isLoading, error, toggleFollow } = useShowData(id, session, showAdult);
  const handleFollow = session ? toggleFollow : () => setShowAuthPrompt(true);
  const { value: ratingValue } = useRating("show", id ? Number(id) : null, session);
  const seasonsComplete = useShowCompletion(id ? Number(id) : null, seasons, session);
  const watchLog = useWatchLog({ mediaType: "show", tmdbId: id ? Number(id) : null, seasons: show?.seasons }, session);
  const progress = useShowProgress(show, session);

  const breadcrumbs = [{ label: "Shows", to: "/shows" }, ...(show ? [{ label: show.name }] : [])];

  if (isLoading) return <AppLayout session={session} breadcrumbs={breadcrumbs}><SkeletonDetailPage /></AppLayout>;
  if (error) return <AppLayout session={session} breadcrumbs={breadcrumbs}><ErrorNote className="mt-12">{error}</ErrorNote></AppLayout>;
  if (!show) return null;

  const firstYear = show.first_air_date ? new Date(show.first_air_date).getFullYear() : null;
  const lastYear = show.last_air_date ? new Date(show.last_air_date).getFullYear() : null;
  const yearRange = firstYear
    ? (show.status === "Ended" && lastYear && lastYear !== firstYear ? `${firstYear}–${lastYear}` : `${firstYear}–`)
    : null;
  const ogImage = tmdbImg(show.backdrop_path, "w1280") ?? tmdbImg(show.poster_path, "w500");
  const isUnreleased = !isShowOut(show, today);
  const jsonLd = [tvSeriesJsonLd(show, genres), breadcrumbJsonLd(breadcrumbs)];
  // Nothing to mark before it starts, or once everything out is seen.
  const canCatchUp = !isUnreleased && seasons.length > 0 && !(progress?.total > 0 && progress.watched === progress.total);

  const details = [
    ["Episode runtime", show.episode_run_time ? `${show.episode_run_time}m` : "—"],
    ["Status", fmt(show.status)],
    ["First air date", fmtDate(show.first_air_date)],
    ["Last air date", fmtDate(show.last_air_date)],
    ["Seasons", fmt(show.number_of_seasons)],
    ["Episodes", fmt(show.number_of_episodes)],
    ["Original title", fmt(show.original_name)],
    ["Original language", fmt(show.original_language)],
    ["Type", fmt(show.type_label)],
  ];

  const meta = [
    yearRange && <span key="y">{yearRange}</span>,
    show.number_of_seasons && <span key="s">{show.number_of_seasons} season{show.number_of_seasons !== 1 ? "s" : ""}</span>,
    show.status && show.status !== showFollowBlock(show) && <span key="st">{show.status}</span>,
    genres.length > 0 && <span key="g">{genres.map((g) => g.name).join(", ")}</span>,
    show.certification && <CertBadge key="c" kind="tv" region={show.certification_region} value={show.certification} />,
  ];

  return (
    <AppLayout session={session} breadcrumbs={breadcrumbs}>
      <PageHead
        title={yearRange ? `${show.name} (${yearRange})` : show.name}
        description={show.overview?.slice(0, 155) || `Discover ${show.name} on watchpapa.`}
        image={ogImage}
        path={`/shows/${id}`}
        type="video.tv_show"
        jsonLd={jsonLd}
      />
      {showAuthPrompt && <AuthPromptModal onClose={() => setShowAuthPrompt(false)} />}
      {followLimitError && <UpgradePromptToast message={followLimitError} onDismiss={clearFollowLimitError} session={session} />}
      <DetailPageLayout
        title={show.name}
        meta={meta}
        backdropPath={show.backdrop_path}
        poster={<PosterCard title={show.name} posterPath={show.poster_path} />}
        actions={<FollowButton isFollowing={isFollowing} onToggle={handleFollow} blockedLabel={showFollowBlock(show)} />}
        panel={
          <MediaActionPanel
            session={session}
            onAuthPrompt={() => setShowAuthPrompt(true)}
            rating={{ mediaType: "show", entityId: show.id, isUnreleased }}
            watched={{ log: watchLog, impliedWatched: ratingValue != null || seasonsComplete }}
            watchlist={{ mediaType: "show", entityId: show.id }}
            onShare={() => setShareOpen(true)}
            progress={progress}
            onCatchUp={canCatchUp ? () => (session ? setCatchingUp(true) : setShowAuthPrompt(true)) : undefined}
            tmdbVoteAvg={show.tmdb_vote_avg}
          />
        }
        aside={
          <>
            {show.watch_providers && (
              <ContentPanel label="Where to watch">
                <WhereToWatch data={show.watch_providers} />
              </ContentPanel>
            )}
            <ContentPanel label="Details">
              <FactList facts={details} />
            </ContentPanel>
          </>
        }
        after={
          <>
            {cast.length > 0 && (
              <ContentPanel label="Cast">
                <CastGrid credits={cast} />
              </ContentPanel>
            )}
            {crew.length > 0 && (
              <ContentPanel label="Crew">
                <CrewSection crew={crew} />
              </ContentPanel>
            )}
          </>
        }
      >
        <Story tagline={show.tagline} overview={show.overview} />

        {seasons.length > 0 && (
          <ContentPanel label="Seasons and episodes">
            <ScrollBox className="max-h-[min(36rem,70svh)]">
              <div>
                {seasons.map((s) => (
                  <SeasonRow key={s.id} season={s} showId={id} progress={progress?.watched > 0 ? progress.bySeason.get(s.season_number) : null} />
                ))}
              </div>
            </ScrollBox>
          </ContentPanel>
        )}
      </DetailPageLayout>
      {isCatchingUp && progress && <CatchUpModal show={show} progress={progress} session={session} onClose={() => setCatchingUp(false)} />}
      {shareOpen && (
        <MediaShareModal
          mediaType="show"
          mediaData={{
            entityId: show.id,
            title: show.name,
            posterPath: show.poster_path,
            releaseYear: firstYear,
            genres: genres.map((g) => g.name),
            overview: show.overview,
          }}
          session={session}
          onClose={() => setShareOpen(false)}
        />
      )}
    </AppLayout>
  );
}

export default ShowPage;
