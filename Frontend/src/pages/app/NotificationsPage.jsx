import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import LoadMoreButton from "../../components/ui/LoadMoreButton.jsx";
import { SkeletonLines } from "../../components/ui/Skeleton.jsx";
import Avatar from "../../components/ui/Avatar.jsx";
import Badge from "../../components/ui/Badge.jsx";
import { cn } from "../../lib/cn.js";
import { useNotifications } from "../../features/notifications/hooks/useNotifications.js";
import { notificationContent } from "../../features/notifications/lib/notificationContent.js";
import { useCurrentUser } from "../../features/profile/CurrentUserContext.jsx";
import { TrashIcon } from "../../components/icons/index.jsx";

function timeAgo(dateStr) {
  const d = new Date(dateStr);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function NotificationRow({ n }) {
  const { text, to, icon: Icon } = notificationContent(n);
  const isUnread = !n.read_at;
  return (
    <li className="border-b border-border">
      <Link to={to} className="flex min-h-16 items-center gap-3 py-3 hover:[&_p]:underline">
        {Icon ? (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center text-text-link"><Icon size={20} /></span>
        ) : (
          <Avatar username={n.actor_username} />
        )}
        <p className={cn("min-w-0 flex-1 underline-offset-4", isUnread ? "font-bold text-white" : "text-text-muted")}>{text}</p>
        {isUnread && <Badge size="xs">New</Badge>}
        <span className="shrink-0 text-sm text-text-faint">{timeAgo(n.created_at)}</span>
      </Link>
    </li>
  );
}

function NotificationsPage({ session }) {
  const { items, loading, hasMore, loadMore, markAllRead, clearAll } = useNotifications(session);
  const { setUnreadNotifications } = useCurrentUser();
  const [clearing, setClearing] = useState(false);

  const handleClearAll = async () => {
    if (!window.confirm("Delete all notifications? This cannot be undone.")) return;
    setClearing(true);
    await clearAll();
    setClearing(false);
  };

  useEffect(() => {
    const t = setTimeout(() => { markAllRead(); setUnreadNotifications(0); }, 800);
    return () => clearTimeout(t);
  }, [markAllRead, setUnreadNotifications]);

  return (
    <AppLayout session={session} breadcrumbs={[{ label: "Notifications" }]}>
      <PageHead title="Notifications" path="/notifications" noindex />
      <PageContainer width="reading">
        <PageHeader size="lg" ruled title="Notifications" actions={items.length > 0 && <Button variant="outline" size="sm" icon={TrashIcon} onClick={handleClearAll} loading={clearing}>Clear all</Button>} />
        {loading && items.length === 0 && <SkeletonLines lines={5} />}
        {!loading && items.length === 0 && <EmptyState title="No notifications yet" description="Observe requests, accepted requests and plan upgrades show up here." action={<Button to="/users" variant="outline" size="sm">Find people</Button>} />}
        {items.length > 0 && <ul>{items.map((n) => <NotificationRow key={n.id} n={n} />)}</ul>}
        {items.length > 0 && <LoadMoreButton onClick={loadMore} loading={loading} hasMore={hasMore} className="mt-6" />}
      </PageContainer>
    </AppLayout>
  );
}

export default NotificationsPage;
