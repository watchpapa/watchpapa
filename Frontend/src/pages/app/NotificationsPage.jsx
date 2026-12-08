import { useEffect, useState } from "react";
import { useConfirm } from "../../hooks/useConfirm.jsx";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import LoadMoreButton from "../../components/ui/LoadMoreButton.jsx";
import { SkeletonLines } from "../../components/ui/Skeleton.jsx";
import PillTabs from "../../components/ui/PillTabs.jsx";
import NotificationList from "../../components/notifications/NotificationList.jsx";
import { useNotifications } from "../../features/notifications/hooks/useNotifications.js";
import { muteTitle, unmuteTitle } from "../../features/notifications/lib/mutes.js";
import { NOTIFICATION_FILTERS } from "../../lib/notificationFeed.js";
import { useCurrentUser } from "../../features/profile/CurrentUserContext.jsx";
import { TrashIcon } from "../../components/icons/index.jsx";

const EMPTY_HINTS = {
  all: "New episodes, releases, arrivals on your services and people show up here.",
  episodes: "New episodes of shows you watch, follow or have on a list.",
  movies: "Releases of movies you follow or have on a list.",
  streaming: "Titles you follow or have listed, once they reach your services. Choose your services in Settings.",
  people: "Observe requests and accepted requests.",
};

function NotificationsPage({ session }) {
  const [filter, setFilter] = useState("all");
  const { items, loading, hasMore, loadMore, markAllRead, clearAll } = useNotifications(session, filter);
  const { setUnreadNotifications } = useCurrentUser();
  const [clearing, setClearing] = useState(false);
  const [muted, setMuted] = useState(null); // the notice whose title was just muted

  const [ask, dialog] = useConfirm();

  const handleClearAll = async () => {
    if (!(await ask({ title: "Delete all notifications?", message: "This cannot be undone.", confirmLabel: "Delete all" }))) return;
    setClearing(true);
    await clearAll();
    setClearing(false);
  };

  const mute = async (item) => {
    const { error } = await muteTitle(session.user.id, item);
    // Muted before: that is what was asked for.
    if (!error || error.code === "23505") setMuted(item);
  };

  const undoMute = async () => {
    const { error } = await unmuteTitle(session.user.id, muted);
    if (!error) setMuted(null);
  };

  useEffect(() => {
    const t = setTimeout(() => { markAllRead(); setUnreadNotifications(0); }, 800);
    return () => clearTimeout(t);
  }, [markAllRead, setUnreadNotifications]);

  return (
    <AppLayout session={session} breadcrumbs={[{ label: "Notifications" }]}>
      <PageHead title="Notifications" path="/notifications" noindex />
      <PageContainer width="reading">
        <PageHeader
          size="lg"
          ruled
          title="Notifications"
          actions={
            <>
              <Button variant="ghost" size="sm" to="/settings#notifications">Settings</Button>
              {items.length > 0 && <Button variant="outline" size="sm" icon={TrashIcon} onClick={handleClearAll} loading={clearing}>Clear all</Button>}
            </>
          }
        />
        <PillTabs tabs={NOTIFICATION_FILTERS} value={filter} onChange={setFilter} aria-label="Filter notifications" className="mb-6" />
        {muted && (
          <p role="status" className="mb-4 flex items-center gap-3 text-sm text-text-muted">
            You will get no more notifications about that title.
            <Button variant="outline" size="xs" onClick={undoMute}>Undo</Button>
          </p>
        )}
        {loading && items.length === 0 && <SkeletonLines lines={5} />}
        {!loading && items.length === 0 && <EmptyState title="Nothing here yet" description={EMPTY_HINTS[filter]} />}
        {items.length > 0 && <NotificationList items={items} onMute={mute} />}
        {items.length > 0 && <LoadMoreButton onClick={loadMore} loading={loading} hasMore={hasMore} className="mt-6" />}
      </PageContainer>
      {dialog}
    </AppLayout>
  );
}

export default NotificationsPage;
