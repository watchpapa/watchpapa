import { useEffect, useState } from "react";
import { cn } from "../../lib/cn.js";

// Section jump-links: a sticky vertical list at lg+, a horizontally
// scrollable strip of tabs below. Highlights the section currently in view.
function SectionNav({ sections, label }) {
  const [active, setActive] = useState(sections[0]?.id);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const els = sections.map((s) => document.getElementById(s.id)).filter(Boolean);
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-96px 0px -60% 0px", threshold: 0 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [sections]);

  const linkClass = (id) =>
    cn(
      "block whitespace-nowrap border-b-2 py-2 text-sm font-semibold transition-colors focus-visible:-outline-offset-2 lg:whitespace-normal lg:border-b-0 lg:border-l-2 lg:pl-3",
      active === id ? "border-ink text-white" : "border-transparent text-text-muted hover:text-white",
    );

  return (
    <nav aria-label={label} className="lg:sticky lg:top-20">
      <ul className="scrollbar-none -mx-3 flex gap-5 overflow-x-auto border-b border-border px-3 sm:-mx-5 sm:px-5 lg:mx-0 lg:flex-col lg:gap-0 lg:overflow-visible lg:border-b-0 lg:px-0">
        {sections.map((s) => (
          <li key={s.id} className="shrink-0">
            <a href={`#${s.id}`} className={cn(linkClass(s.id), s.danger && "text-red-300 hover:text-red-200")} aria-current={active === s.id ? "true" : undefined}>
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default SectionNav;
