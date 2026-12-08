import { useEffect, useRef, useState } from "react";
import DetailHero from "./DetailHero.jsx";
import { cn } from "../../lib/cn.js";

// Detail page shell (movie / show / season / episode / person).
//   <lg   : title block, panel, children, aside, after
//   lg    : panel | children, aside, after
//   xl+   : panel | children, after | aside   (aside only where a page has one)
// Each block is mounted once; the grid only moves it. A slim title bar slides in
// under the header once the title block scrolls away.
function DetailPageLayout({ title, subtitle, meta, backdropPath, poster, actions, panel, aside, after, children }) {
  const heroRef = useRef(null);
  const [heroGone, setHeroGone] = useState(false);

  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(([entry]) => setHeroGone(!entry.isIntersecting), { rootMargin: "-56px 0px 0px 0px", threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="mx-auto max-w-[1600px]">
      <div
        aria-hidden={!heroGone}
        className={cn(
          "pointer-events-none fixed inset-x-0 top-14 z-30 border-b border-border bg-bg px-3 transition-[transform,opacity] duration-200 sm:px-5 lg:px-8 landscape-short:top-12",
          heroGone ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0",
        )}
      >
        {/* Same side padding and width as the page, so the title lines up with it. */}
        <p className="mx-auto max-w-[1600px] truncate py-2 text-sm font-bold text-white">{title}</p>
      </div>

      <DetailHero heroRef={heroRef} title={title} subtitle={subtitle} meta={meta} backdropPath={backdropPath} poster={poster} actions={actions} />

      <div
        className={cn(
          "grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-[260px_minmax(0,1fr)]",
          aside && "xl:grid-cols-[260px_minmax(0,1fr)_300px] xl:grid-rows-[auto_1fr]",
        )}
      >
        {panel && <div className="min-w-0 lg:col-start-1 lg:row-span-3">{panel}</div>}
        <div className={cn("min-w-0 space-y-8 lg:col-start-2", !panel && "lg:col-span-2 lg:col-start-1")}>{children}</div>
        {aside && <div className={cn("min-w-0 space-y-8 lg:col-start-2 xl:col-start-3 xl:row-span-2 xl:row-start-1", !panel && "lg:col-span-2 lg:col-start-1 xl:col-span-1 xl:col-start-3")}>{aside}</div>}
        {after && <div className={cn("min-w-0 space-y-8 lg:col-start-2", !panel && "lg:col-span-2 lg:col-start-1")}>{after}</div>}
      </div>
    </div>
  );
}

export default DetailPageLayout;
