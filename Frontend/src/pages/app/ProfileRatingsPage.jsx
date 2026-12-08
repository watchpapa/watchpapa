import { useState } from "react";
import { useParams } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Select from "../../components/ui/Select.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import LoadMoreButton from "../../components/ui/LoadMoreButton.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import { useProfileData } from "../../features/profile/hooks/useProfileData.js";
import { useProfileRatings } from "../../features/profile/hooks/useProfileRatings.js";
import { ACTIVITY_GRID, ProfileActivityRow } from "../../components/profile/ProfileActivityRow.jsx";
import { LockIcon, UserIcon } from "../../components/icons/index.jsx";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "rating_desc", label: "Highest rating" },
  { value: "rating_asc", label: "Lowest rating" },
  { value: "release_desc", label: "Newest release" },
  { value: "release_asc", label: "Oldest release" },
];

function RatingSkeletons() {
  return (
    <div className={ACTIVITY_GRID}>
      {Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="my-3 h-[84px]" />)}
    </div>
  );
}

// Only a page of ratings is loaded at a time, so the count says what is shown.
function countLine(count, hasMore) {
  if (hasMore) return `${count} shown`;
  return `${count} rating${count !== 1 ? "s" : ""}`;
}

function ProfileRatingsPage({ session }) {
  const { username } = useParams();
  const { profile, isOwn, canViewRatings, loading, notFound } = useProfileData(username, session);
  const [sort, setSort] = useState("newest");
  const { ratings, loading: ratingsLoading, hasMore, loadMore } = useProfileRatings(
    canViewRatings ? profile?.id : null,
    { sort },
  );

  const breadcrumbs = [{ label: username, to: `/u/${username}` }, { label: "Ratings" }];

  if (loading) {
    return (
      <AppLayout session={session} breadcrumbs={breadcrumbs}>
        <PageContainer width="standard" className="space-y-6" aria-busy="true">
          <Skeleton className="h-10 w-56" />
          <RatingSkeletons />
        </PageContainer>
      </AppLayout>
    );
  }

  if (notFound || !profile) {
    return (
      <AppLayout session={session}>
        <EmptyState icon={UserIcon} title="Profile not found" description={`@${username} doesn't exist.`} />
      </AppLayout>
    );
  }

  const isEmpty = ratings.length === 0 && !ratingsLoading;

  return (
    <AppLayout session={session} breadcrumbs={breadcrumbs}>
      <PageHead
        title={`${profile.username} — Ratings — watchpapa`}
        description={`${profile.username}'s ratings on watchpapa.`}
        path={`/u/${profile.username}/ratings`}
        noindex
      />

      <PageContainer width="standard">
        <PageHeader
          title={isOwn ? "Your ratings" : `@${username}\u2019s ratings`}
          subtitle={canViewRatings && ratings.length > 0 ? countLine(ratings.length, hasMore) : null}
          size="lg"
          ruled
          actions={
            canViewRatings && (
              <label className="flex items-center gap-2 text-sm text-text-dim">
                <span className="whitespace-nowrap">Sort by</span>
                <Select size="sm" value={sort} onChange={setSort} options={SORT_OPTIONS} />
              </label>
            )
          }
        />

        {!canViewRatings ? (
          <EmptyState icon={LockIcon} title="This account is private" description={`Observe @${profile.username} to see their ratings once your request is accepted.`} />
        ) : isEmpty ? (
          <EmptyState compact title="No ratings yet." />
        ) : ratings.length === 0 ? (
          <RatingSkeletons />
        ) : (
          <>
            <ul className={ACTIVITY_GRID}>
              {ratings.map((r) => <ProfileActivityRow key={r.id} entry={r} />)}
            </ul>
            <LoadMoreButton onClick={loadMore} loading={ratingsLoading} hasMore={hasMore} className="pt-6" />
          </>
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default ProfileRatingsPage;
