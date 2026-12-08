import { tmdbImg } from "../../lib/tmdbImage.js";
import { cn } from "../../lib/cn.js";

// Title block for detail pages: a full-width still, then poster, title, facts
// and actions set directly on the page.
//   meta — array of strings/nodes, shown side by side
function DetailHero({ title, subtitle, meta = [], backdropPath, poster, actions, heroRef, className }) {
  const backdrop = backdropPath ? tmdbImg(backdropPath, "w1280") : null;
  const metaItems = meta.filter(Boolean);

  return (
    <section ref={heroRef} className={cn("mb-8", className)}>
      {backdrop && (
        // Breaks out of the page padding; html/body clip any overshoot.
        <div className="relative left-1/2 -mt-5 h-52 w-screen -translate-x-1/2 sm:-mt-6 sm:h-72 lg:h-[400px]" aria-hidden>
          <img src={backdrop} alt="" className="h-full w-full object-cover object-[center_30%]" loading="eager" decoding="async" fetchPriority="high" />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent from-20% via-bg/70 via-60% to-bg" />
        </div>
      )}
      <div className={cn("relative flex gap-4 sm:gap-8", backdrop ? "-mt-16 items-end sm:-mt-32 lg:-mt-56" : "items-start")}>
        {poster && <div className="w-[104px] shrink-0 xs:w-[120px] sm:w-[170px] lg:w-[240px]">{poster}</div>}
        <div className="min-w-0 flex-1 pb-1">
          {subtitle && <div className="mb-2 text-sm text-text">{subtitle}</div>}
          <h1 className="break-words text-2xl font-black leading-none tracking-tight text-white sm:text-5xl lg:text-7xl">{title}</h1>
          {metaItems.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-text-muted sm:text-base">
              {metaItems.map((m, i) => <span key={i}>{m}</span>)}
            </div>
          )}
          {actions && <div className="mt-4 flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </div>
    </section>
  );
}

export default DetailHero;
