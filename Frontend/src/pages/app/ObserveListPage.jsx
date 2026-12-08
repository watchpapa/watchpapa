import { useParams } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import { Skeleton, SkeletonLines } from "../../components/ui/Skeleton.jsx";
import { useProfileData } from "../../features/profile/hooks/useProfileData.js";
import { useObserveList } from "../../features/observe/hooks/useObserveList.js";
import { UserList } from "../../components/observe/UserResultRow.jsx";

// A profile's observers or observing list. kind: 'observers' | 'observing'.
function ObserveListPage({ session, kind }) {
  const { username } = useParams();
  const { profile, canViewRatings, loading, notFound } = useProfileData(username, session);
  const { list, loading: listLoading } = useObserveList(canViewRatings ? profile?.id : null, kind);
  const heading = kind === "observers" ? "Observers" : "Observing";
  const breadcrumbs = [{ label: username, to: `/u/${username}` }, { label: heading }];

  if (loading) {
    return <AppLayout session={session} breadcrumbs={breadcrumbs}><PageContainer width="reading" className="space-y-6"><Skeleton className="h-10 w-56" /><SkeletonLines lines={6} /></PageContainer></AppLayout>;
  }
  if (notFound || !profile) {
    return <AppLayout session={session}><EmptyState title="Profile not found" description={`@${username} doesn't exist.`} /></AppLayout>;
  }

  return (
    <AppLayout session={session} breadcrumbs={breadcrumbs}>
      <PageHead title={`${heading}: ${profile.username}`} path={`/u/${profile.username}/${kind}`} noindex />
      <PageContainer width="reading">
        <PageHeader size="lg" ruled title={heading} subtitle={`@${profile.username}`} />
        {!canViewRatings ? (
          <EmptyState title="This account is private" />
        ) : listLoading ? (
          <SkeletonLines lines={6} />
        ) : list.length === 0 ? (
          <EmptyState title={kind === "observers" ? "No observers yet" : "Not observing anyone yet"} />
        ) : (
          <UserList users={list} session={session} />
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default ObserveListPage;
