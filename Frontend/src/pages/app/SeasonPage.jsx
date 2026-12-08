import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import DetailPageLayout from "../../components/detail/DetailPageLayout.jsx";
import PosterCard from "../../components/detail/PosterCard.jsx";
import ContentPanel from "../../components/detail/ContentPanel.jsx";
import CastGrid from "../../components/detail/CastGrid.jsx";
import CrewSection from "../../components/detail/CrewSection.jsx";
import FollowButton from "../../components/detail/FollowButton.jsx";
import MediaActionPanel from "../../components/detail/MediaActionPanel.jsx";
import AuthPromptModal from "../../components/AuthPromptModal.jsx";
import SkeletonDetailPage from "../../components/detail/SkeletonDetailPage.jsx";
import { useSeasonData } from "../../features/season/hooks/useSeasonData.js";
import { useShowFollow } from "../../features/show/hooks/useShowFollow.js";
import { showFollowBlock } from "../../lib/followGate.js";
import { useWatchLog } from "../../features/watchlist/hooks/useWatchLog.js";
import { isSeasonOut } from "../../lib/released.js";
import { useToday } from "../../hooks/useToday.js";
import { useShowProgress } from "../../features/watchlist/hooks/useShowProgress.js";
import UpgradePromptToast from "../../components/subscription/UpgradePromptToast.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import Story from "../../components/detail/Story.jsx";
import FactList from "../../components/detail/FactList.jsx";
import EpisodeList from "../../components/detail/EpisodeList.jsx";
import PrevNext from "../../components/detail/PrevNext.jsx";
import { longDate } from "../../lib/dates.js";
import { tvSeasonJsonLd, breadcrumbJsonLd } from "../../lib/structuredData.js";

function SeasonPage({ session }) {
  const today = useToday();
  const { id: showId, seasonNumber } = useParams();
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const { season, show, episodes, seasons, cast, crew, isLoading, error } = useSeasonData(showId, seasonNumber);
  const followBlockedLabel = showFollowBlock(show);
  const { isFollowing, toggleFollow, followLimitError, clearFollowLimitError } = useShowFollow(showId, session, { blocked: !!followBlockedLabel });
  const handleFollow = session ? toggleFollow : () => setShowAuthPrompt(true);
  const watchLog = useWatchLog(
    { mediaType: "season", tmdbId: season?.id, showId: show?.tmdb_id, seasonNumber: season?.season_number, seasons: show?.seasons },
    session,
  );
  const progress = useShowProgress(show, session);

  const currentIdx = seasons.findIndex((s) => s.season_number === season?.season_number);
  const prevSeason = currentIdx > 0 ? seasons[currentIdx - 1] : null;
  const nextSeason = currentIdx >= 0 && currentIdx < seasons.length - 1 ? seasons[currentIdx + 1] : null;

  const breadcrumbs = [
    { label: "Shows", to: "/shows" },
    { label: show?.name ?? "Show", to: `/shows/${showId}` },
    ...(season ? [{ label: season.name }] : []),
  ];

  if (isLoading) return <AppLayout session={session} breadcrumbs={breadcrumbs}><SkeletonDetailPage /></AppLayout>;
  if (error) return <AppLayout session={session} breadcrumbs={breadcrumbs}><ErrorNote className="mt-12">{error}</ErrorNote></AppLayout>;
  if (!season || !show) return null;

  const episodeCount = episodes.length || season.episodes?.length || 0;
  const details = [
    ["Air date", longDate(season.air_date)],
    ["Episodes", episodeCount],
    ["Season number", season.season_number ?? "—"],
  ];
  const neighbour = (other) => other && { title: other.name, to: `/shows/${showId}/seasons/${other.season_number}` };
  const meta = [
    season.air_date && <span key="y">{new Date(season.air_date).getFullYear()}</span>,
    episodeCount > 0 && <span key="e">{episodeCount} episode{episodeCount !== 1 ? "s" : ""}</span>,
  ];

  return (
    <AppLayout session={session} breadcrumbs={breadcrumbs}>
      <PageHead
        title={`${show.name} — ${season.name}`}
        description={season.overview?.slice(0, 155) || `Season ${season.season_number} of ${show.name} on watchpapa.`}
        path={`/shows/${showId}/seasons/${seasonNumber}`}
        jsonLd={[tvSeasonJsonLd(season, show), breadcrumbJsonLd(breadcrumbs)]}
      />
      {showAuthPrompt && <AuthPromptModal onClose={() => setShowAuthPrompt(false)} />}
      {followLimitError && <UpgradePromptToast message={followLimitError} onDismiss={clearFollowLimitError} session={session} />}
      <DetailPageLayout
        title={season.name}
        subtitle={<Link to={`/shows/${showId}`} className="hover:text-white">{show.name}</Link>}
        meta={meta}
        backdropPath={show.backdrop_path}
        poster={<PosterCard title={season.name} posterPath={season.poster_path} />}
        actions={<FollowButton isFollowing={isFollowing} onToggle={handleFollow} blockedLabel={followBlockedLabel} />}
        panel={
          <MediaActionPanel
            session={session}
            onAuthPrompt={() => setShowAuthPrompt(true)}
            rating={{
              mediaType: "season",
              entityId: season.id,
              tmdbShowId: show.tmdb_id,
              seasonNumber: season.season_number,
              isUnreleased: !isSeasonOut(season, show, today),
            }}
            watched={{ log: watchLog }}
            progress={progress?.bySeason.get(season.season_number)}
          />
        }
        aside={
          <ContentPanel label="Details">
            <FactList facts={details} />
          </ContentPanel>
        }
        after={(cast.length > 0 || crew.length > 0) && (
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
        )}
      >
        <Story overview={season.overview} />

        {episodes.length > 0 && (
          <ContentPanel label="Episodes">
            <EpisodeList episodes={episodes} showId={showId} seasonNumber={seasonNumber} />
          </ContentPanel>
        )}

        <PrevNext noun="season" previous={neighbour(prevSeason)} next={neighbour(nextSeason)} />
      </DetailPageLayout>
    </AppLayout>
  );
}

export default SeasonPage;
