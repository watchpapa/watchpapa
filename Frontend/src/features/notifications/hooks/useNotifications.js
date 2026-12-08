import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import { invalidateList, listKey, readList, writeList } from "../../../lib/listCache.js";
import { NOTIFICATION_FILTERS } from "../../../lib/notificationFeed.js";

const PAGE_SIZE = 30;
const TTL = 120_000; // "live" surface — restore on quick Back, else refetch
const NOTHING = { key: null, items: [], page: 0, hasMore: false };

export async function fetchNotifications({ filter = "all", limit = PAGE_SIZE, page = 0 } = {}) {
  const types = NOTIFICATION_FILTERS.find((entry) => entry.value === filter)?.types ?? null;
  const { data } = await supabase.rpc("get_notifications", { p_limit: limit, p_offset: page * limit, p_types: types });
  return data ?? [];
}

const asFeed = (rows, page) => ({ items: rows, page, hasMore: rows.length === PAGE_SIZE });

// The current user's notifications of one filter, newest first.
export function useNotifications(session, filter = "all") {
  const uid = session?.user?.id ?? null;
  const key = uid ? listKey("notifications", { uid, filter }) : null;
  const [feed, setFeed] = useState(() => ({ ...NOTHING, key, ...readList(key, TTL) }));
  const [isBusy, setBusy] = useState(false);

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    const cached = readList(key, TTL);
    Promise.resolve(cached ?? fetchNotifications({ filter }).then((rows) => asFeed(rows, 0))).then(
      (found) => !cancelled && setFeed({ ...found, key }),
    );
    return () => {
      cancelled = true;
    };
  }, [key, filter]);

  useEffect(() => {
    if (feed.key && feed.items.length > 0) writeList(feed.key, feed);
  }, [feed]);

  const loadMore = useCallback(async () => {
    setBusy(true);
    const page = feed.page + 1;
    const rows = await fetchNotifications({ filter, page });
    setFeed((current) => ({ ...current, ...asFeed(rows, page), items: [...current.items, ...rows] }));
    setBusy(false);
  }, [filter, feed.page]);

  const markAllRead = useCallback(async () => {
    const readAt = new Date().toISOString();
    setFeed((current) => ({ ...current, items: current.items.map((item) => (item.read_at ? item : { ...item, read_at: readAt })) }));
    await supabase.rpc("mark_notifications_read", { p_ids: null });
  }, []);

  const clearAll = useCallback(async () => {
    if (!uid) return;
    setBusy(true);
    await supabase.from("notification").delete().eq("recipient_id", uid);
    invalidateList("notifications");
    setFeed((current) => ({ ...current, items: [], page: 0, hasMore: false }));
    setBusy(false);
  }, [uid]);

  const isLoaded = key !== null && feed.key === key;
  return {
    items: isLoaded ? feed.items : NOTHING.items,
    hasMore: isLoaded && feed.hasMore,
    loading: isBusy || (key !== null && !isLoaded),
    loadMore,
    markAllRead,
    clearAll,
  };
}
