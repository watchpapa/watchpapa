import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import MediaCard from "./MediaCard.jsx";
import SectionTitle from "../ui/SectionTitle.jsx";
import ScrollStrip from "../ui/ScrollStrip.jsx";
import { SpinnerIcon } from "../icons/index.jsx";
import { cn } from "../../lib/cn.js";
import { useRowScrollRestore } from "../../hooks/index.js";

const LOAD_MORE_SCROLL_THRESHOLD = 72;
const MOBILE_LOAD_DEBOUNCE_MS = 400;

// Card slot width per breakpoint — MediaCard itself is fluid (w-full).
export const ROW_SLOT_CLASS = "w-[104px] shrink-0 snap-start xs:w-[112px] sm:w-[132px] lg:w-[150px] 2xl:w-[168px] 3xl:w-[190px]";

// Middle of the 2:3 poster: the row's top padding plus 0.75 of the slot width
// above. Keep in step with ROW_SLOT_CLASS.
const ARROW_TOP_CLASS = "top-[calc(0.5rem+150px*0.75)] 2xl:top-[calc(0.5rem+168px*0.75)] 3xl:top-[calc(0.5rem+190px*0.75)]";

// Horizontal poster strip. Touch: swipe with scroll-snap, loads more at the
// end. Pointer devices (lg+): the chevrons of ScrollStrip.
function MediaRow({ title, items, session, onLoadMore, hasMore = false, isLoadingMore = false, action, rowKey }) {
  const scrollRef = useRef(null);
  const loadMoreTimerRef = useRef(null);
  const loadMoreTriggeredRef = useRef(false);

  useRowScrollRestore(scrollRef, rowKey ?? title, items.length > 0);

  // If the row doesn't overflow on a phone (few cards), fetch more so the
  // scroll-end loader is reachable.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !onLoadMore || !hasMore || isLoadingMore) return;
    if (window.matchMedia("(min-width: 768px)").matches) return;
    if (el.scrollWidth <= el.clientWidth + 8) onLoadMore();
  }, [items.length, hasMore, isLoadingMore, onLoadMore]);

  const tryLoadMoreAtScrollEnd = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !onLoadMore || !hasMore || isLoadingMore) return;
    if (el.scrollLeft + el.clientWidth < el.scrollWidth - LOAD_MORE_SCROLL_THRESHOLD) {
      loadMoreTriggeredRef.current = false;
      return;
    }
    if (loadMoreTriggeredRef.current) return;
    loadMoreTriggeredRef.current = true;
    onLoadMore();
  }, [onLoadMore, hasMore, isLoadingMore]);

  useEffect(() => {
    if (!isLoadingMore) loadMoreTriggeredRef.current = false;
  }, [isLoadingMore]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const onScroll = () => {
      if (window.matchMedia("(min-width: 1024px)").matches) return;
      window.clearTimeout(loadMoreTimerRef.current);
      loadMoreTimerRef.current = window.setTimeout(() => {
        loadMoreTimerRef.current = null;
        tryLoadMoreAtScrollEnd();
      }, MOBILE_LOAD_DEBOUNCE_MS);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.clearTimeout(loadMoreTimerRef.current);
    };
  }, [tryLoadMoreAtScrollEnd]);

  return (
    <section className="group/row">
      <SectionTitle size="lg" action={action}>{title}</SectionTitle>
      <ScrollStrip scrollRef={scrollRef} itemCount={items.length} arrowTopClass={ARROW_TOP_CLASS} hasMore={hasMore} isLoadingMore={isLoadingMore} onLoadMore={onLoadMore}>
        {items.map((item) => (
          <div key={`${item.type}-${item.id}`} className={ROW_SLOT_CLASS}>
            <MediaCard {...item} isAuthenticated={!!session} />
          </div>
        ))}
        {isLoadingMore && (
          <div className={cn(ROW_SLOT_CLASS, "flex aspect-[2/3] items-center justify-center text-text-dim")} aria-hidden>
            <SpinnerIcon size={22} />
          </div>
        )}
      </ScrollStrip>
    </section>
  );
}

export default MediaRow;
