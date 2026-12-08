import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "../../lib/cn.js";

// A list that scrolls inside a limited height instead of making the page longer.
// `className` sets that height; the child is the list itself.
function ScrollBox({ className, scrollClassName, children }) {
  const boxRef = useRef(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);

  const measure = useCallback(() => {
    const box = boxRef.current;
    // One pixel of slack: zoomed screens report fractional scroll positions.
    setHasMoreBelow(box.scrollHeight - box.scrollTop - box.clientHeight > 1);
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(boxRef.current);
    observer.observe(boxRef.current.firstElementChild);
    return () => observer.disconnect();
  }, [measure]);

  return (
    <div className={cn("relative flex min-h-0 flex-col", className)}>
      <div
        ref={boxRef}
        onScroll={measure}
        className={cn("min-h-0 overflow-y-auto pr-2 [&_a:focus-visible]:-outline-offset-2 [scrollbar-color:var(--color-border-strong)_transparent] [scrollbar-width:thin]", scrollClassName)}
      >
        {children}
      </div>
      {/* With the half row above it, says there is more where scrollbars are hidden. */}
      {hasMoreBelow && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-bg" aria-hidden />}
    </div>
  );
}

export default ScrollBox;
