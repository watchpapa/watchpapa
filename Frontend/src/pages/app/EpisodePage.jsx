import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import DetailPageLayout from "../../components/detail/DetailPageLayout.jsx";
import ContentPanel from "../../components/detail/ContentPanel.jsx";
import CastGrid from "../../components/detail/CastGrid.jsx";
import CrewSection from "../../components/detail/CrewSection.jsx";
import FollowButton from "../../components/detail/FollowButton.jsx";
import MediaActionPanel from "../../components/detail/MediaActionPanel.jsx";
import AuthPromptModal from "../../components/AuthPromptModal.jsx";
import SkeletonDetailPage from "../../components/detail/SkeletonDetailPage.jsx";
import { useEpisodeData } from "../../features/episode/hooks/useEpisodeData.js";
import { useShowFollow } from "../../features/show/hooks/useShowFollow.js";
import { showFollowBlock } from "../../lib/followGate.js";
import UpgradePromptToast from "../../components/subscription/UpgradePromptToast.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import Story from "../../components/detail/Story.jsx";
import FactList from "../../components/detail/FactList.jsx";
import EpisodeList from "../../components/detail/EpisodeList.jsx";
import PrevNext from "../../components/detail/PrevNext.jsx";
import { longDate } from "../../lib/dates.js";
import { tmdbImg } from "../../lib/tmdbImage.js";
import { tvEpisodeJsonLd, breadcrumbJsonLd } from "../../lib/structuredData.js";
import { TvIcon } from "../../components/icons/index.jsx";
import { useWatchLog } from "../../features/watchlist/hooks/useWatchLog.js";
import { isEpisodeOut } from "../../lib/released.js";
import { useToday } from "../../hooks/useToday.js";

function EpisodePage({ session }) {
  const today = useToday();
  const { id: showId, seasonNumber, episodeNumber } = useParams();
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const { episode, season, show, siblings, cast, crew, isLoading, error } = useEpisodeData(showId, seasonNumber, episodeNumber);
  const followBlockedLabel = showFollowBlock(show);
  const { isFollowing, toggleFollow, followLimitError, clearFollowLimitError } = useShowFollow(showId, session, { blocked: !!followBlockedLabel });
  const handleFollow = session ? toggleFollow : () => setShowAuthPrompt(true);
  const watchLog = useWatchLog(
    {
      mediaType: "episode",
      tmdbId: episode?.id,
      showId: show?.tmdb_id,
      seasonNumber: season?.season_number,
      episodeNumber: episode?.episode_number,
      seasons: show?.seasons,
    },
    session,
  );

  const breadcrumbs = [
    { label: "Shows", to: "/shows" },
    { label: show?.name ?? "Show", to: `/shows/${showId}` },
    { label: season?.name ?? "Season", to: `/shows/${showId}/seasons/${seasonNumber}` },
    ...(episode ? [{ label: episode.name }] : []),
  ];

  if (isLoading) return <AppLayout session={session} breadcrumbs={breadcrumbs}><SkeletonDetailPage /></AppLayout>;
  if (error) return <AppLayout session={session} breadcrumbs={breadcrumbs}><ErrorNote className="mt-12">{error}</ErrorNote></AppLayout>;
  if (!episode || !season || !show) return null;

  const episodeJsonLd = [tvEpisodeJsonLd(episode, season, show), breadcrumbJsonLd(breadcrumbs)];

  const allEps = [...(season.episodes ?? [])].sort((a, b) => a.episode_number - b.episode_number);
  const totalEps = allEps.length;
  const currentEpIdx = allEps.findIndex((e) => e.episode_number === episode.episode_number);
  const prevEp = currentEpIdx > 0 ? allEps[currentEpIdx - 1] : null;
  const nextEp = currentEpIdx >= 0 && currentEpIdx < allEps.length - 1 ? allEps[currentEpIdx + 1] : null;
  const code = `S${String(season.season_number).padStart(2, "0")}E${String(episode.episode_number).padStart(2, "0")}`;

  const details = [
    ["Runtime", episode.runtime ? `${episode.runtime}m` : "—"],
    ["Air date", longDate(episode.air_date)],
    ["Episode", `${episode.episode_number}${totalEps ? ` of ${totalEps}` : ""}`],
  ];
  const meta = [
    <span key="code" className="font-mono font-semibold text-text">{code}</span>,
    episode.air_date && <span key="d">{longDate(episode.air_date)}</span>,
    episode.runtime && <span key="r">{episode.runtime}m</span>,
  ];

  const neighbour = (other) => other && { title: `${other.episode_number}. ${other.name}`, to: `/shows/${showId}/seasons/${seasonNumber}/episodes/${other.episode_number}` };

  const still = (
    <div className="relative aspect-video w-full overflow-hidden rounded-md border border-border bg-surface-4">
      {episode.poster_path ? (
        <img src={tmdbImg(episode.poster_path, "w300")} alt={episode.name} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-text-faint">
          <TvIcon size={32} />
        </div>
      )}
    </div>
  );

  return (
    <AppLayout session={session} breadcrumbs={breadcrumbs}>
      <PageHead
        title={`${show.name} ${code} — ${episode.name}`}
        description={episode.overview?.slice(0, 155) || `${episode.name} · ${show.name}`}
        path={`/shows/${showId}/seasons/${seasonNumber}/episodes/${episodeNumber}`}
        jsonLd={episodeJsonLd}
      />
      {showAuthPrompt && <AuthPromptModal onClose={() => setShowAuthPrompt(false)} />}
      {followLimitError && <UpgradePromptToast message={followLimitError} onDismiss={clearFollowLimitError} session={session} />}
      <DetailPageLayout
        title={episode.name}
        subtitle={
          <>
            <Link to={`/shows/${showId}`} className="hover:text-white">{show.name}</Link>
            <span className="mx-1.5 text-text-faint">/</span>
            <Link to={`/shows/${showId}/seasons/${seasonNumber}`} className="hover:text-white">{season.name}</Link>
          </>
        }
        meta={meta}
        backdropPath={show.backdrop_path ?? episode.poster_path}
        poster={<div className="w-full lg:w-auto">{still}</div>}
        actions={<FollowButton isFollowing={isFollowing} onToggle={handleFollow} blockedLabel={followBlockedLabel} />}
        panel={
          <MediaActionPanel
            session={session}
            onAuthPrompt={() => setShowAuthPrompt(true)}
            rating={{
              mediaType: "episode",
              entityId: episode.id,
              tmdbShowId: show.tmdb_id,
              seasonNumber: season.season_number,
              episodeNumber: episode.episode_number,
              isUnreleased: !isEpisodeOut({ ...episode, season_number: season.season_number }, show, today),
            }}
            watched={{ log: watchLog }}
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
        <Story overview={episode.overview} />
        <PrevNext noun="episode" previous={neighbour(prevEp)} next={neighbour(nextEp)} />

        {siblings.length > 0 && (
          <ContentPanel label="Other episodes">
            <EpisodeList episodes={siblings} showId={showId} seasonNumber={seasonNumber} />
          </ContentPanel>
        )}
      </DetailPageLayout>
    </AppLayout>
  );
}

export default EpisodePage;
