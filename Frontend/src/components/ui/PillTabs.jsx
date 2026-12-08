import { useEffect, useRef } from "react";
import { cn } from "../../lib/cn.js";

// Text tabs on a rule, the chosen one underlined. Horizontal
// scroll with snap on narrow screens (never wraps/overflows), the active tab
// is scrolled into view, and the whole thing is a real tablist.
//
// tabs: [{ value, label, count?, badge?, icon?: Component, disabled?, className? }]
function PillTabs({ tabs, value, onChange, size = "md", className, fill = false, "aria-label": ariaLabel }) {
  const listRef = useRef(null);
  const activeRef = useRef(null);

  // Keep the active pill visible by scrolling ONLY this tablist's own
  // horizontal overflow — never scrollIntoView(), which also walks the window
  // and yanks the whole page vertically when the strip is below the fold.
  useEffect(() => {
    const c = listRef.current;
    const a = activeRef.current;
    if (!c || !a) return;
    const cr = c.getBoundingClientRect();
    const ar = a.getBoundingClientRect();
    const pad = 8;
    if (ar.left < cr.left + pad) c.scrollLeft -= cr.left + pad - ar.left;
    else if (ar.right > cr.right - pad) c.scrollLeft += ar.right - (cr.right - pad);
  }, [value]);

  const sizeClass = size === "sm" ? "h-8 text-xs" : size === "lg" ? "h-11 text-sm" : "h-10 text-sm";

  function onKeyDown(e) {
    const idx = tabs.findIndex((t) => t.value === value);
    if (idx < 0) return;
    let next = null;
    if (e.key === "ArrowRight") next = tabs[(idx + 1) % tabs.length];
    if (e.key === "ArrowLeft") next = tabs[(idx - 1 + tabs.length) % tabs.length];
    if (e.key === "Home") next = tabs[0];
    if (e.key === "End") next = tabs[tabs.length - 1];
    if (next && !next.disabled) {
      e.preventDefault();
      onChange(next.value);
    }
  }

  return (
    <div
      role="tablist"
      ref={listRef}
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={cn(
        "scrollbar-none flex max-w-full snap-x gap-5 overflow-x-auto border-b border-border",
        fill && "w-full",
        className,
      )}
    >
      {tabs.map((t) => {
        const active = t.value === value;
        const Icon = t.icon;
        return (
          <button
            key={t.value}
            ref={active ? activeRef : null}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            disabled={t.disabled}
            onClick={() => onChange(t.value)}
            className={cn(
              // The ring is drawn inside the tab, where the scrolling strip cannot clip it.
              "inline-flex shrink-0 snap-start items-center justify-center gap-1.5 whitespace-nowrap border-b-2 px-0.5 font-semibold transition-colors focus-visible:-outline-offset-2 disabled:opacity-40",
              sizeClass,
              fill && "flex-1",
              active ? "border-ink text-white" : "border-transparent text-text-muted hover:text-white",
              t.className,
            )}
          >
            {Icon && <Icon size={15} />}
            {t.label}
            {t.count != null && (
              <span className="text-xs font-normal text-text-muted">
                {t.count}
              </span>
            )}
            {t.badge != null && t.badge !== 0 && (
              <span className="rounded-full bg-surface-4 px-1.5 py-0.5 text-xs font-bold leading-none text-white">{t.badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default PillTabs;
