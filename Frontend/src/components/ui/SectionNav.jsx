import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/cn.js";
import { currentSection } from "../../lib/currentSection.js";

// Section jump-links: a sticky vertical list at lg+, a horizontally
// scrollable strip of tabs below. Highlights the section currently in view.
function SectionNav({ sections, label }) {
  const [active, setActive] = useState(sections[0]?.id);
  const navRef = useRef(null);
  const jumpedTo = useRef(null);

  useEffect(() => {
    // The sections are looked up on every scroll: a page that is still loading
    // does not have them yet.
    function mark() {
      const found = sections.flatMap(({ id }) => {
        const element = document.getElementById(id);
        return element ? [{ id, top: element.getBoundingClientRect().top }] : [];
      });
      const id = currentSection({
        sections: found,
        viewportHeight: window.innerHeight,
        remaining: document.documentElement.scrollHeight - window.innerHeight - window.scrollY,
        jumpedTo: jumpedTo.current,
      });
      if (id) setActive(id);
    }
    // Scrolling by hand ends the jump.
    const forgetJump = () => {
      jumpedTo.current = null;
    };
    window.addEventListener("scroll", mark, { passive: true });
    window.addEventListener("resize", mark);
    window.addEventListener("wheel", forgetJump, { passive: true });
    window.addEventListener("touchstart", forgetJump, { passive: true });
    return () => {
      window.removeEventListener("scroll", mark);
      window.removeEventListener("resize", mark);
      window.removeEventListener("wheel", forgetJump);
      window.removeEventListener("touchstart", forgetJump);
    };
  }, [sections]);

  // A list taller than the window scrolls itself to keep the marked link in sight.
  // Not scrollIntoView(), which would move the page as well.
  useEffect(() => {
    const nav = navRef.current;
    const link = nav?.querySelector("[aria-current]");
    if (!link) return;
    const box = nav.getBoundingClientRect();
    const spot = link.getBoundingClientRect();
    if (spot.top < box.top) nav.scrollTop -= box.top - spot.top;
    else if (spot.bottom > box.bottom) nav.scrollTop += spot.bottom - box.bottom;
  }, [active]);

  const jump = (id) => {
    jumpedTo.current = id;
    setActive(id);
  };

  const linkClass = (id) =>
    cn(
      "block whitespace-nowrap border-b-2 py-2 text-sm font-semibold transition-colors focus-visible:-outline-offset-2 lg:whitespace-normal lg:border-b-0 lg:border-l-2 lg:pl-3",
      active === id ? "border-ink text-white" : "border-transparent text-text-muted hover:text-white",
    );

  return (
    <nav ref={navRef} aria-label={label} className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
      <ul className="scrollbar-none -mx-3 flex gap-5 overflow-x-auto border-b border-border px-3 sm:-mx-5 sm:px-5 lg:mx-0 lg:flex-col lg:gap-0 lg:overflow-visible lg:border-b-0 lg:px-0">
        {sections.map((s) => (
          <li key={s.id} className="shrink-0">
            <a href={`#${s.id}`} onClick={() => jump(s.id)} className={cn(linkClass(s.id), s.danger && "text-red-300 hover:text-red-200")} aria-current={active === s.id ? "true" : undefined}>
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default SectionNav;
