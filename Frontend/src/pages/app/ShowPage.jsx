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
import WhereToWatch from "../../components/detail/WhereToWatch.jsx";
import UpgradePromptToast from "../../components/subscription/UpgradePromptToast.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import Button from "../../components/ui/Button.jsx";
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

function SeasonRow({ season, showId }) {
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
      <p className="min-w-0 flex-1 font-bold text-white underline-offset-4 group-hover:underline">{season.name}</p>
      <p className="shrink-0 text-right text-sm text-text-muted">
        <span className="block">{episodeCount} episode{episodeCount !== 1 ? "s" : ""}</span>
        {season.air_date && <span className="block">{new Date(season.air_date).getFullYear()}</span>}
      </p>
    </Link>
  );
}

function ShowPage({ session, showAdult }) {
  const { id } = useParams();
  const [showAllSeasons, setShowAllSeasons] = useState(false);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const { show, genres, seasons, cast, crew, isFollowing, followLimitError, clearFollowLimitError, isLoading, error, toggleFollow } = useShowData(id, session, showAdult);
  const handleFollow = session ? toggleFollow : () => setShowAuthPrompt(true);
  const { value: ratingValue } = useRating("show", id ? Number(id) : null, session);
  const seasonsComplete = useShowCompletion(id ? Number(id) : null, seasons, session);
  const watchLog = useWatchLog("show", id ? Number(id) : null, session);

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
  const isUnreleased = !!(show.first_air_date && new Date(show.first_air_date) > new Date());
  const jsonLd = [tvSeriesJsonLd(show, genres), breadcrumbJsonLd(breadcrumbs)];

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

  const visibleSeasons = showAllSeasons ? seasons : seasons.slice(0, 5);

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
            watched={{
              entries: watchLog.entries,
              count: watchLog.count,
              loading: watchLog.loading,
              impliedWatched: ratingValue != null || seasonsComplete,
              busy: watchLog.busy,
              onLogWatch: watchLog.logWatch,
              onRemoveEntry: watchLog.removeEntry,
            }}
            watchlist={{ mediaType: "show", entityId: show.id }}
            onShare={() => setShareOpen(true)}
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
            <div>
              {visibleSeasons.map((s) => <SeasonRow key={s.id} season={s} showId={id} />)}
            </div>
            {seasons.length > 5 && (
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setShowAllSeasons((v) => !v)}>
                {showAllSeasons ? "Show less" : `Show all ${seasons.length} seasons`}
              </Button>
            )}
          </ContentPanel>
        )}
      </DetailPageLayout>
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
