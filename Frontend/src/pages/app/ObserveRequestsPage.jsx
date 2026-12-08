import { Link } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Avatar from "../../components/ui/Avatar.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import { SkeletonLines } from "../../components/ui/Skeleton.jsx";
import { useObserveRequests } from "../../features/observe/hooks/useObserveRequests.js";
import { useCurrentUser } from "../../features/profile/CurrentUserContext.jsx";

function RequestRow({ request, onRespond }) {
  const username = request.observer?.username ?? "Someone";
  return (
    <li className="flex flex-col gap-3 border-b border-border py-3 sm:flex-row sm:items-center">
      <Link to={`/u/${username}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar username={username} />
        <div className="min-w-0">
          <p className="truncate font-bold text-white">{username}</p>
          <p className="text-sm text-text-muted">wants to observe you</p>
        </div>
      </Link>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
        <Button size="sm" onClick={() => onRespond(request.observer_id, true)}>Accept</Button>
        <Button size="sm" variant="outline" onClick={() => onRespond(request.observer_id, false)}>Deny</Button>
      </div>
    </li>
  );
}

function ObserveRequestsPage({ session }) {
  const { requests, loading, respond } = useObserveRequests(session);
  const { refreshCounts } = useCurrentUser();
  const handleRespond = async (id, accept) => { await respond(id, accept); refreshCounts(); };

  return (
    <AppLayout session={session} breadcrumbs={[{ label: "Observe requests" }]}>
      <PageHead title="Observe requests" path="/observe-requests" noindex />
      <PageContainer width="reading">
        <PageHeader size="lg" ruled title="Observe requests" subtitle="People asking to observe your private account." />
        {loading ? (
          <SkeletonLines lines={4} />
        ) : requests.length === 0 ? (
          <EmptyState title="No pending requests" description="When your account is private, people who want to observe you wait here." />
        ) : (
          <ul>{requests.map((r) => <RequestRow key={r.observer_id} request={r} onRespond={handleRespond} />)}</ul>
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default ObserveRequestsPage;
