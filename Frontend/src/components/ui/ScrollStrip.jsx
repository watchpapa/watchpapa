import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, SpinnerIcon } from "../icons/index.jsx";
import { cn } from "../../lib/cn.js";

const SCROLL_EDGE = 8;

const ARROW_CLASS = "absolute z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md border border-border-hover bg-bg text-white transition-opacity hover:border-ink disabled:pointer-events-none disabled:opacity-0 lg:flex";
const SHOWN_ON_HOVER = "lg:opacity-0 lg:group-hover/row:opacity-100 lg:focus-visible:opacity-100";

// A sideways strip: swipe with scroll-snap on touch, chevrons on hover from lg up.
// The section around it is a `group/row`. `arrowTopClass` puts the chevrons level
// with the middle of the pictures. With `hasMore` the right one also asks for more.
function ScrollStrip({ scrollRef, itemCount, arrowTopClass, hasMore = false, isLoadingMore = false, onLoadMore, children }) {
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(true);

  const updateArrowVisibility = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setShowLeftArrow(scrollLeft > SCROLL_EDGE);
    setShowRightArrow(scrollLeft + clientWidth < scrollWidth - SCROLL_EDGE || hasMore);
  }, [scrollRef, hasMore]);

  useLayoutEffect(() => {
    updateArrowVisibility();
  }, [itemCount, updateArrowVisibility]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => updateArrowVisibility());
    ro.observe(el);
    el.addEventListener("scroll", updateArrowVisibility, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", updateArrowVisibility);
    };
  }, [scrollRef, updateArrowVisibility]);

  const delta = () => Math.max(240, (scrollRef.current?.clientWidth ?? 480) * 0.8);
  const scrollLeftBy = () => scrollRef.current?.scrollBy({ left: -delta(), behavior: "smooth" });
  const scrollRightBy = () => {
    const el = scrollRef.current;
    if (!el) return;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - SCROLL_EDGE;
    if (atEnd && hasMore && onLoadMore) { onLoadMore(); return; }
    el.scrollBy({ left: delta(), behavior: "smooth" });
  };

  return (
    <div className="relative">
      <button type="button" onClick={scrollLeftBy} aria-label="Scroll left" disabled={!showLeftArrow} className={cn(ARROW_CLASS, arrowTopClass, "-left-3 xl:-left-5", showLeftArrow && SHOWN_ON_HOVER)}>
        <ChevronLeftIcon size={20} strokeWidth={2.5} />
      </button>

      <div
        ref={scrollRef}
        className="scrollbar-none -mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto overflow-y-hidden scroll-px-3 px-3 pb-3 pt-2 sm:-mx-5 sm:scroll-px-5 sm:px-5 lg:mx-0 lg:snap-none lg:px-1"
      >
        {children}
      </div>

      <button type="button" onClick={scrollRightBy} aria-label={hasMore ? "Scroll right or load more" : "Scroll right"} disabled={!showRightArrow || isLoadingMore} className={cn(ARROW_CLASS, arrowTopClass, "-right-3 xl:-right-5", showRightArrow && SHOWN_ON_HOVER)}>
        {isLoadingMore ? <SpinnerIcon size={16} /> : <ChevronRightIcon size={20} strokeWidth={2.5} />}
      </button>
    </div>
  );
}

export default ScrollStrip;
