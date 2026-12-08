import { useState } from "react";
import { useParams } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import { Skeleton, SkeletonRatingCard } from "../../components/ui/Skeleton.jsx";
import { useProfileData } from "../../features/profile/hooks/useProfileData.js";
import { useProfileRatings } from "../../features/profile/hooks/useProfileRatings.js";
import { ProfileRatingCard } from "../../components/profile/ProfileRatingCard.jsx";

function ProfileRatingsPage({ session }) {
  const { username } = useParams();
  const { profile, isOwn, canViewRatings, loading, notFound } = useProfileData(username, session);
  const [sort, setSort] = useState("newest");
  const { ratings, loading: ratingsLoading, hasMore, loadMore } = useProfileRatings(
    canViewRatings ? profile?.id : null,
    { sort },
  );

  const breadcrumbs = [{ label: username }];

  if (loading) {
    return (
      <AppLayout session={session} breadcrumbs={breadcrumbs}>
        <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-0" aria-busy="true">
          <div className="space-y-2">
            <Skeleton className="h-7 w-44" />
            <Skeleton className="h-4 w-20" />
          </div>
          <Skeleton className="h-10 w-64 rounded-lg" />
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => <SkeletonRatingCard key={i} />)}
          </div>
        </div>
      </AppLayout>
    );
  }

  if (notFound || !profile) {
    return (
      <AppLayout session={session}>
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <p className="text-lg font-semibold text-white">Profile not found</p>
          <p className="mt-1 text-sm text-text-faint">@{username} doesn't exist.</p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout session={session} breadcrumbs={breadcrumbs}>
      <PageHead
        title={`${profile.username} — Ratings — watchpapa`}
        description={`${profile.username}'s ratings on watchpapa.`}
        path={`/u/${profile.username}/ratings`}
        noindex
      />

      <div className="mx-auto max-w-3xl space-y-6 py-6 px-4 sm:px-0">
        {/* Header */}
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-white">
            {isOwn ? "Your" : `@${username}'s`} Ratings
          </h1>
          <p className="text-sm text-text-faint">
            {ratings.length === 0 && !ratingsLoading ? "No ratings yet." : `${ratings.length} rating${ratings.length !== 1 ? "s" : ""}`}
          </p>
        </div>

        {!canViewRatings ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-border/50 bg-bg py-16 text-center">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--color-text-faint)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <p className="mt-3 text-sm font-semibold text-white">This account is private</p>
            <p className="mt-1 text-xs text-text-faint">
              Observe @{profile.username} to see their ratings once your request is accepted.
            </p>
          </div>
        ) : (
          <>
            {/* Sort controls */}
            <div className="flex items-center gap-3">
              <label htmlFor="sort-select" className="text-xs font-semibold text-text-dim first-letter:capitalize">Sort by</label>
              <select
                id="sort-select"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="rounded-lg border border-border bg-surface-3 px-3 py-2 text-sm text-white transition hover:border-border-hover"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="rating_desc">Rating: High → Low</option>
                <option value="rating_asc">Rating: Low → High</option>
                <option value="release_desc">Release: Newest first</option>
                <option value="release_asc">Release: Oldest first</option>
              </select>
            </div>

            {/* Ratings grid */}
            {ratings.length === 0 && !ratingsLoading && (
              <p className="text-sm text-text-faint">No ratings yet.</p>
            )}

            {ratings.length === 0 && ratingsLoading && (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-6">
                {Array.from({ length: 12 }).map((_, i) => <SkeletonRatingCard key={i} />)}
              </div>
            )}

            {ratings.length > 0 && (
              <>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-6">
                  {ratings.map((r) => <ProfileRatingCard key={r.id} rating={r} />)}
                </div>
                {hasMore && (
                  <button
                    onClick={loadMore}
                    disabled={ratingsLoading}
                    className="mx-auto block rounded-xl border border-border bg-surface-3 px-5 py-2 text-sm font-semibold text-text-dim transition hover:border-border-hover hover:text-white disabled:opacity-50"
                  >
                    {ratingsLoading ? "Loading…" : "Load more"}
                  </button>
                )}
              </>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}

export default ProfileRatingsPage;
