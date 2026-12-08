import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase.js";
import { fetchNotifications } from "../../features/notifications/hooks/useNotifications.js";
import { NOTIFICATION_FILTERS } from "../../lib/notificationFeed.js";
import NotificationList from "../notifications/NotificationList.jsx";
import PillTabs from "../ui/PillTabs.jsx";
import { useCurrentUser } from "../../features/profile/CurrentUserContext.jsx";
import IconButton from "../ui/IconButton.jsx";
import Popover from "../ui/Popover.jsx";
import { BellIcon } from "../icons/index.jsx";

const BELL_SIZE = 8;

// Header bell: unread badge from CurrentUserContext (shared with the account
// menu / tab bar badges) and the latest notifications of one filter in a
// viewport-clamped popover.
function NotificationBell() {
  const me = useCurrentUser();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [shown, setShown] = useState({ filter: null, items: [] });
  const anchorRef = useRef(null);

  if (!me.isAuthenticated) return null;

  const show = async (next) => {
    setFilter(next);
    setShown({ filter: next, items: await fetchNotifications({ filter: next, limit: BELL_SIZE }) });
  };

  const handleOpen = async () => {
    setOpen(!open);
    if (open) return;
    await show(filter);
    if (me.unreadNotifications > 0) {
      me.setUnreadNotifications(0);
      await supabase.rpc("mark_notifications_read", { p_ids: null });
    }
  };

  const isLoaded = shown.filter === filter;
  const close = () => setOpen(false);

  return (
    <>
      <IconButton ref={anchorRef} label="Notifications" onClick={handleOpen} badge={me.unreadNotifications} active={open} aria-haspopup="dialog" aria-expanded={open} className="h-9 w-9 md:h-10 md:w-10">
        <BellIcon size={19} />
      </IconButton>
      <Popover open={open} anchorRef={anchorRef} onClose={close} width={380} aria-label="Notifications">
        <div className="flex items-center justify-between px-4 pt-3">
          <p className="text-sm font-bold text-white">Notifications</p>
          <Link to="/notifications" onClick={close} className="text-xs font-semibold text-heading hover:text-white">
            See all
          </Link>
        </div>
        <PillTabs size="sm" tabs={NOTIFICATION_FILTERS} value={filter} onChange={show} aria-label="Filter notifications" className="gap-4 px-4" />
        <div className="max-h-[60svh] overflow-y-auto px-4 py-3">
          {!isLoaded ? (
            <p className="py-8 text-center text-xs text-text-faint">Loading…</p>
          ) : shown.items.length === 0 ? (
            <p className="py-8 text-center text-xs text-text-faint">Nothing here yet</p>
          ) : (
            <NotificationList items={shown.items} isCompact onOpen={close} />
          )}
        </div>
      </Popover>
    </>
  );
}

export default NotificationBell;
