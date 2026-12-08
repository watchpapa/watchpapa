import { Link } from "react-router-dom";
import QuickFollow from "./QuickFollow.jsx";
import { tmdbImg } from "../../lib/tmdbImage.js";

// A date-only string is a calendar day, so it is read as local midnight.
const asDay = (date) => new Date(`${date}T00:00:00`);
const shortDate = (date) => asDay(date).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

// Soonest first; a title without a date goes last.
const bySoonest = (a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999");

// Release dates beside the lead title: what watchpapa is for, on the first screen.
function ComingSoonList({ title, items, isAuthenticated }) {
  const sorted = [...items].sort(bySoonest);
  const thisYear = new Date().getFullYear();

  return (
    <section aria-label={title} className="absolute inset-0 flex flex-col">
      <h2 className="border-b-2 border-ink pb-3 text-2xl font-extrabold tracking-tight text-white">{title}</h2>
      <ol className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-8 pr-2 [scrollbar-color:var(--color-border-strong)_transparent] [scrollbar-width:thin]">
        {sorted.map((item) => {
          const to = item.type === "movie" ? `/movies/${item.id}` : `/shows/${item.id}`;
          return (
            <li key={`${item.type}-${item.id}`} className="flex items-center gap-3 border-b border-border py-2">
              <time dateTime={item.date ?? undefined} className="w-14 shrink-0 text-[15px] font-extrabold tabular-nums text-white">
                {item.date ? shortDate(item.date) : "Soon"}
                {item.date && asDay(item.date).getFullYear() !== thisYear && (
                  <span className="block text-xs font-normal text-text-muted">{asDay(item.date).getFullYear()}</span>
                )}
              </time>
              <Link to={to} className="group flex min-w-0 flex-1 items-center gap-3">
                <span className="h-14 w-[37px] shrink-0 overflow-hidden rounded-sm bg-surface-3">
                  {item.posterPath && <img src={tmdbImg(item.posterPath, "w185")} alt="" className="h-full w-full object-cover" loading="lazy" />}
                </span>
                <span className="line-clamp-2 text-sm font-semibold leading-tight text-white underline-offset-4 group-hover:underline">{item.title}</span>
              </Link>
              <QuickFollow
                title={item.title}
                isFollowing={item.isFollowing}
                onToggle={item.onFollowToggle}
                isAuthenticated={isAuthenticated}
                blockedLabel={item.followBlockedLabel}
              />
            </li>
          );
        })}
      </ol>
      {/* With the half row above it, says there is more where scrollbars are hidden. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-bg" aria-hidden />
    </section>
  );
}

export default ComingSoonList;
