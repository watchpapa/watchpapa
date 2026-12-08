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
import { useMovieData } from "../../features/movie/hooks/useMovieData.js";
import { movieFollowBlock } from "../../lib/followGate.js";
import { useWatchLog } from "../../features/watchlist/hooks/useWatchLog.js";
import WhereToWatch from "../../components/detail/WhereToWatch.jsx";
import UpgradePromptToast from "../../components/subscription/UpgradePromptToast.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import { MediaShareModal } from "../../components/detail/MediaShareModal.jsx";
import { tmdbImg } from "../../lib/tmdbImage.js";
import { movieJsonLd, breadcrumbJsonLd } from "../../lib/structuredData.js";
import CertBadge from "../../components/detail/CertBadge.jsx";
import { useRating } from "../../features/rating/hooks/useRating.js";

// TMDB collection names already end in "Collection" ("The Matrix Collection"); avoid "the The … Collection Collection".
function collectionLabel(name) {
  const base = String(name ?? "").replace(/^the\s+/i, "");
  return `Part of the ${/collection$/i.test(base) ? base : `${base} Collection`}`;
}

function fmt(val, fallback = "—") {
  return val ?? fallback;
}

function fmtDate(val) {
  if (!val) return "—";
  return new Date(val).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

function fmtMoney(val) {
  if (!val || val === 0) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(val);
}

function fmtRuntime(val) {
  if (!val) return null;
  const h = Math.floor(val / 60);
  const m = val % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function MoviePage({ session, showAdult }) {
  const { id } = useParams();
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const { movie, genres, cast, crew, isFollowing, followLimitError, clearFollowLimitError, isLoading, error, toggleFollow } = useMovieData(id, session, showAdult);
  const handleFollow = session ? toggleFollow : () => setShowAuthPrompt(true);
  const { value: ratingValue } = useRating("movie", id ? Number(id) : null, session);
  const watchLog = useWatchLog("movie", id ? Number(id) : null, session);

  const breadcrumbs = [{ label: "Movies", to: "/movies" }, ...(movie ? [{ label: movie.title }] : [])];

  if (isLoading) return <AppLayout session={session} breadcrumbs={breadcrumbs}><SkeletonDetailPage /></AppLayout>;
  if (error) return <AppLayout session={session} breadcrumbs={breadcrumbs}><ErrorNote className="mt-12">{error}</ErrorNote></AppLayout>;
  if (!movie) return null;

  const year = movie.release_date ? new Date(movie.release_date).getFullYear() : null;
  const ogImage = tmdbImg(movie.backdrop_path, "w1280") ?? tmdbImg(movie.poster_path, "w500");
  const directorPeople = crew.find((c) => c.department === "Directing")?.jobs.find((j) => j.job === "Director")?.people ?? [];
  const director = directorPeople[0];
  const isUnreleased = !!(movie.release_date && new Date(movie.release_date) > new Date());
  const jsonLd = [movieJsonLd(movie, genres, director), breadcrumbJsonLd(breadcrumbs)];

  const details = [
    ["Release date", fmtDate(movie.release_date)],
    ["Original title", fmt(movie.original_title)],
    ["Original language", fmt(movie.original_language)],
    ["Runtime", fmtRuntime(movie.runtime) ?? "—"],
    ["Status", fmt(movie.status)],
    ["Budget", fmtMoney(movie.budget)],
    ["Revenue", fmtMoney(movie.revenue)],
  ];

  const meta = [
    year && <span key="y">{year}</span>,
    fmtRuntime(movie.runtime) && <span key="r">{fmtRuntime(movie.runtime)}</span>,
    genres.length > 0 && <span key="g">{genres.map((g) => g.name).join(", ")}</span>,
    movie.certification && <CertBadge key="c" kind="movie" region={movie.certification_region} value={movie.certification} />,
    isUnreleased && <span key="u" className="font-semibold text-amber-300">Coming {fmtDate(movie.release_date)}</span>,
    director && <span key="d">Directed by <Link to={`/people/${director.id}`} className="font-semibold text-text hover:text-white">{director.name}</Link></span>,
  ];

  return (
    <AppLayout session={session} breadcrumbs={breadcrumbs}>
      <PageHead
        title={year ? `${movie.title} (${year})` : movie.title}
        description={movie.overview?.slice(0, 155) || `Discover ${movie.title} on watchpapa.`}
        image={ogImage}
        path={`/movies/${id}`}
        type="video.movie"
        jsonLd={jsonLd}
      />
      {showAuthPrompt && <AuthPromptModal onClose={() => setShowAuthPrompt(false)} />}
      {followLimitError && <UpgradePromptToast message={followLimitError} onDismiss={clearFollowLimitError} session={session} />}
      <DetailPageLayout
        title={movie.title}
        meta={meta}
        backdropPath={movie.backdrop_path}
        poster={<PosterCard title={movie.title} posterPath={movie.poster_path} />}
        actions={<FollowButton isFollowing={isFollowing} onToggle={handleFollow} blockedLabel={movieFollowBlock(movie)} />}
        panel={
          <MediaActionPanel
            session={session}
            onAuthPrompt={() => setShowAuthPrompt(true)}
            rating={{ mediaType: "movie", entityId: movie.id, isUnreleased }}
            watched={{
              entries: watchLog.entries,
              count: watchLog.count,
              loading: watchLog.loading,
              impliedWatched: ratingValue != null,
              busy: watchLog.busy,
              onLogWatch: watchLog.logWatch,
              onRemoveEntry: watchLog.removeEntry,
            }}
            watchlist={{ mediaType: "movie", entityId: movie.id }}
            onShare={() => setShareOpen(true)}
            tmdbVoteAvg={movie.tmdb_vote_avg}
          />
        }
        aside={
          <>
            {movie.watch_providers && (
              <ContentPanel label="Where to watch">
                <WhereToWatch data={movie.watch_providers} />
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
        <Story tagline={movie.tagline} overview={movie.overview} />

        {movie.collection && (
          <Link to={`/collections/${movie.collection.id}`} className="inline-block text-sm font-semibold text-white underline decoration-border-hover underline-offset-4 hover:decoration-ink">
            {collectionLabel(movie.collection.name)}
          </Link>
        )}
      </DetailPageLayout>
      {shareOpen && (
        <MediaShareModal
          mediaType="movie"
          mediaData={{
            entityId: movie.id,
            title: movie.title,
            posterPath: movie.poster_path,
            releaseYear: year,
            genres: genres.map((g) => g.name),
            overview: movie.overview,
          }}
          session={session}
          onClose={() => setShareOpen(false)}
        />
      )}
    </AppLayout>
  );
}

export default MoviePage;
