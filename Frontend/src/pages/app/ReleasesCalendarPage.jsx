import { useRef, useState } from "react";
import { Link } from "react-router-dom";

import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import { useCalendarData } from "../../features/calendar/hooks/useCalendarData.js";
import { useSubscription } from "../../features/subscription/hooks/useSubscription.js";
import { tmdbImg } from "../../lib/tmdbImage.js";
import { CalendarIcon, ListIcon } from "../../components/icons/index.jsx";

const TIER_LIMITS = {
  free:     { type: "separate", shows: 3, movies: 1 },
  premium:  { type: "combined", total: 10 },
  pro:      { type: "separate", shows: 100, movies: 100 },
  pro_plus: { type: "separate", shows: 100, movies: 100 },
  god:      { type: "unlimited" },
};

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];
const DAY_LABELS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function buildCalendarDays(year, month) {
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);
  const startDow = (firstDay.getDay() + 6) % 7;
  const days = [];

  for (let i = 0; i < startDow; i++) days.push(null);
  for (let d = 1; d <= lastDay.getDate(); d++) {
    days.push(new Date(year, month - 1, d));
  }
  const remainder = 7 - (days.length % 7);
  if (remainder < 7) for (let i = 0; i < remainder; i++) days.push(null);

  return days;
}

function toDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// Split a buildCalendarDays() array into Mon–Sun rows. Every row holds at least
// one real date (the builder only pads partial edge weeks, never whole ones).
function toWeeks(days) {
  const out = [];
  for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7));
  return out;
}

// The true Mon–Sun dates for a calendar row, filling in the null pad slots with
// their real (adjacent-month) dates so the week always shows seven days.
function weekRowDates(row) {
  const firstIdx = row.findIndex(Boolean);
  const firstDate = row[firstIdx];
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(firstDate);
    d.setDate(firstDate.getDate() + (i - firstIdx));
    return d;
  });
}

// Index of the week row containing `date`, or 0 if it isn't in this month.
function weekIndexOf(year, month, date) {
  const key = toDateKey(date);
  const idx = toWeeks(buildCalendarDays(year, month)).findIndex((w) =>
    w.some((d) => d && toDateKey(d) === key),
  );
  return idx < 0 ? 0 : idx;
}

function MinusIcon() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d="M5 12h14" />
    </svg>
  );
}

function ChevronLeft() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 18l-6-6 6-6" /></svg>
  );
}

function ChevronRight() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 18l6-6-6-6" /></svg>
  );
}

// Collapse multiple episodes from the same show+season into a single "Season X" row.
function collapseEntries(entries) {
  const seasonMap = new Map();
  const order = [];

  for (const entry of entries) {
    if (entry.type === "episode" && entry.seasonNumber != null) {
      const key = `${entry.showId}-${entry.seasonNumber}`;
      if (!seasonMap.has(key)) {
        seasonMap.set(key, { representative: entry, count: 0 });
        order.push({ kind: "season", key });
      }
      seasonMap.get(key).count++;
    } else {
      order.push({ kind: "raw", entry });
    }
  }

  return order.map(({ kind, key, entry }) => {
    if (kind === "raw") return entry;
    const { representative, count } = seasonMap.get(key);
    if (count === 1) return representative; // single episode — keep as-is
    return {
      type: "season_group",
      showId: representative.showId,
      showName: representative.showName,
      seasonNumber: representative.seasonNumber,
      count,
    };
  });
}

function CalendarEntry({ entry, isToday }) {
  const episodeCls = isToday
    ? "block truncate rounded px-1 py-0.5 text-xs font-semibold leading-tight text-amber-300 transition hover:bg-amber-900/30 hover:text-amber-100"
    : "block truncate rounded px-1 py-0.5 text-xs font-medium leading-tight text-text transition hover:bg-surface-4 hover:text-white";
  const movieCls = isToday
    ? "block truncate rounded px-1 py-0.5 text-xs font-semibold leading-tight text-amber-300 transition hover:bg-amber-900/30 hover:text-amber-100"
    : "block truncate rounded px-1 py-0.5 text-xs font-medium leading-tight text-text transition hover:bg-surface-4 hover:text-white";
  const codeCls = isToday ? "text-amber-400/80" : "text-text-dim";

  if (entry.type === "season_group") {
    const label = entry.seasonNumber != null ? `Season ${entry.seasonNumber}` : "Season";
    return (
      <Link
        to={`/shows/${entry.showId}/seasons/${entry.seasonNumber}`}
        className={episodeCls}
        title={`${entry.showName} — ${label} (${entry.count} episodes)`}
      >
        {entry.showName} <span className={codeCls}>{label}</span>
      </Link>
    );
  }

  if (entry.type === "episode") {
    const code = entry.seasonNumber != null
      ? `S${entry.seasonNumber}E${entry.episodeNumber}`
      : `E${entry.episodeNumber}`;
    return (
      <Link
        to={`/shows/${entry.showId}/seasons/${entry.seasonNumber}/episodes/${entry.episodeNumber}`}
        className={episodeCls}
        title={`${entry.showName}: ${entry.name}`}
      >
        {entry.showName} <span className={codeCls}>{code}</span>
      </Link>
    );
  }

  return (
    <Link
      to={`/movies/${entry.movieId}`}
      className={movieCls}
      title={entry.name}
    >
      {entry.name}
    </Link>
  );
}

function DayCell({ date, entries = [], isHovered = false, onMouseEnter, onMouseLeave }) {
  const isToday = date && toDateKey(date) === toDateKey(new Date());
  const collapsed = collapseEntries(entries);

  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={isHovered && date ? { transform: "scale(1.06)", zIndex: 10 } : undefined}
      className={`min-h-[90px] rounded-xl border p-1.5 transition-[transform,border-color,background-color] duration-150 md:min-h-[100px] md:rounded-2xl md:p-2 ${
        date
          ? isToday
            ? "border-amber-700/60 bg-surface-2"
            : isHovered
            ? "border-border-hover bg-surface shadow-lg shadow-black/50"
            : "border-border/50 bg-surface"
          : "border-transparent"
      }`}
    >
      {date && (
        <>
          <p className={`mb-1 text-right text-[11px] font-bold ${
            isToday ? "text-amber-400" : isHovered ? "text-text-dim" : "text-text-faint"
          }`}>
            {date.getDate()}
          </p>
          <div className="space-y-0.5">
            {collapsed.map((e, i) => <CalendarEntry key={i} entry={e} isToday={isToday} />)}
          </div>
        </>
      )}
    </div>
  );
}

function DockCalendarGrid({ days, calendarEntries }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  return (
    <div className="grid grid-cols-7 gap-1">
      {days.map((date, i) => {
        const key = date ? toDateKey(date) : `empty-${i}`;
        const entries = date ? (calendarEntries[toDateKey(date)] ?? []) : [];
        return (
          <DayCell
            key={key}
            date={date}
            entries={entries}
            isHovered={i === hoveredIdx}
            onMouseEnter={date ? () => setHoveredIdx(i) : undefined}
            onMouseLeave={date ? () => setHoveredIdx(null) : undefined}
          />
        );
      })}
    </div>
  );
}

function GridView({ days, calendarEntries, isLoading }) {
  return (
    <>
      <div className="grid grid-cols-7 gap-1 mb-2">
        {DAY_LABELS.map((d, i) => (
          <div key={d} className="rounded-xl border border-border/50 py-2 text-center text-xs font-bold text-text-dim">
            <span className="hidden lg:inline">{d}</span>
            <span className="lg:hidden">{DAY_SHORT[i]}</span>
          </div>
        ))}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-7 gap-1">
          {days.map((date, i) => (
            date
              ? <div key={i} className="min-h-[90px] animate-pulse rounded-xl bg-surface-3 md:min-h-[100px] md:rounded-2xl" aria-hidden />
              : <div key={i} aria-hidden />
          ))}
        </div>
      ) : (
        <DockCalendarGrid days={days} calendarEntries={calendarEntries} />
      )}
    </>
  );
}

function AgendaView({ year, month, calendarEntries }) {
  const days = buildCalendarDays(year, month);
  const activeDays = days
    .filter(Boolean)
    .filter((d) => (calendarEntries[toDateKey(d)] ?? []).length > 0);

  if (activeDays.length === 0) {
    return <p className="py-10 text-center text-sm text-text-faint">No releases this month.</p>;
  }

  return (
    <div className="space-y-2">
      {activeDays.map((d) => {
        const key = toDateKey(d);
        const entries = calendarEntries[key] ?? [];
        const isToday = key === toDateKey(new Date());
        const collapsed = collapseEntries(entries);
        const dateLabel = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
        return (
          <div
            key={key}
            className={`rounded-2xl border p-3 ${
              isToday ? "border-amber-700/60 bg-surface-2" : "border-border/50 bg-surface"
            }`}
          >
            <p className={`mb-2 text-xs font-bold ${isToday ? "text-amber-400" : "text-text-dim"}`}>
              {isToday ? "Today · " : ""}{dateLabel}
            </p>
            <div className="space-y-1">
              {collapsed.map((e, i) => <CalendarEntry key={i} entry={e} isToday={isToday} />)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Phone-only. Seven Mon–Sun rows for one week. Days outside the loaded month
// (a week straddling a month boundary) render greyed with no entries — the
// calendar data hook is month-scoped, so those days never carry releases here.
function WeekView({ weekDates, calendarEntries, currentMonth }) {
  const todayKey = toDateKey(new Date());
  return (
    <div className="space-y-1.5">
      {weekDates.map((d) => {
        const key = toDateKey(d);
        const inMonth = d.getMonth() + 1 === currentMonth;
        const entries = inMonth ? (calendarEntries[key] ?? []) : [];
        const collapsed = collapseEntries(entries);
        const isToday = key === todayKey;
        const label = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
        return (
          <div
            key={key}
            className={`rounded-xl border p-2.5 ${
              isToday
                ? "border-amber-700/60 bg-surface-2"
                : inMonth
                ? "border-border/50 bg-surface"
                : "border-border/60 bg-bg"
            }`}
          >
            <p className={`mb-1 text-[11px] font-bold ${
              isToday ? "text-amber-400" : inMonth ? "text-text-dim" : "text-text-faint"
            }`}>
              {isToday ? "Today · " : ""}{label}
            </p>
            {collapsed.length > 0 ? (
              <div className="space-y-0.5">
                {collapsed.map((e, i) => <CalendarEntry key={i} entry={e} isToday={isToday} />)}
              </div>
            ) : (
              <p className="text-[11px] text-text-faint">—</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SidebarSection({ label, items, renderItem }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="mb-2 text-[11px] font-bold first-letter:capitalize text-text-muted">{label}</p>
      <ul className="space-y-2">
        {items.map((item) => renderItem(item))}
      </ul>
    </div>
  );
}

function FollowCounter({ showCount, movieCount, tier }) {
  const limits = TIER_LIMITS[tier] ?? TIER_LIMITS.free;
  if (limits.type === "unlimited") return null;

  if (limits.type === "combined") {
    const used = showCount + movieCount;
    const total = limits.total;
    const pct = Math.min(100, Math.round((used / total) * 100));
    const nearLimit = used >= total * 0.8;
    return (
      <div className="mb-4 space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-text-faint">Combined follows</span>
          <span className={`font-bold tabular-nums ${nearLimit ? "text-amber-400" : "text-text-dim"}`}>
            {used}<span className="font-normal text-text-faint">/{total}</span>
          </span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-surface-3">
          <div
            className={`h-full rounded-full transition ${nearLimit ? "bg-amber-500" : "bg-surface-4"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  const showPct = Math.min(100, Math.round((showCount / limits.shows) * 100));
  const moviePct = Math.min(100, Math.round((movieCount / limits.movies) * 100));
  const showNear = showCount >= limits.shows * 0.8;
  const movieNear = movieCount >= limits.movies * 0.8;

  return (
    <div className="mb-4 space-y-2">
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-text-faint">Shows</span>
          <span className={`font-bold tabular-nums ${showNear ? "text-amber-400" : "text-text-dim"}`}>
            {showCount}<span className="font-normal text-text-faint">/{limits.shows}</span>
          </span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-surface-3">
          <div className={`h-full rounded-full transition ${showNear ? "bg-amber-500" : "bg-surface-4"}`} style={{ width: `${showPct}%` }} />
        </div>
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-text-faint">Movies</span>
          <span className={`font-bold tabular-nums ${movieNear ? "text-amber-400" : "text-text"}`}>
            {movieCount}<span className="font-normal text-text-faint">/{limits.movies}</span>
          </span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-surface-3">
          <div className={`h-full rounded-full transition ${movieNear ? "bg-amber-500" : "bg-surface-4"}`} style={{ width: `${moviePct}%` }} />
        </div>
      </div>
    </div>
  );
}

function PosterThumb({ src, alt, isMovie }) {
  return (
    <div className="h-10 w-7 flex-shrink-0 overflow-hidden rounded border border-border bg-surface-2">
      {src ? (
        <img src={tmdbImg(src, "w92")} alt={alt} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-text-faint">
          <svg aria-hidden="true" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            {isMovie ? <><path d="M2 8h20M2 16h20M8 4v16M16 4v16" /><rect x="2" y="4" width="20" height="16" rx="2" /></> : <rect x="2" y="6" width="20" height="14" rx="2" />}
          </svg>
        </div>
      )}
    </div>
  );
}

function FollowedSidebar({ shows, movies, onUnfollowShow, onUnfollowMovie, tier, pendingUnfollows, onUndo }) {
  const empty = shows.length === 0 && movies.length === 0;
  return (
    <aside className="order-2 flex w-full flex-col md:order-1 md:w-[230px] md:flex-shrink-0 md:sticky md:top-[4.5rem] md:self-start lg:w-[250px]">
      <div className="flex flex-col rounded-2xl border border-border/50 bg-surface-2 p-4 overflow-hidden max-h-[55svh] md:max-h-[calc(100svh-5.5rem)]">
        <h2 className="mb-3 shrink-0 text-sm font-extrabold text-text-dim">Followed</h2>
        <div className="shrink-0">
          <FollowCounter showCount={shows.length} movieCount={movies.length} tier={tier} />
        </div>
        <Link
          to="/follows"
          className="shrink-0 mt-1 block w-full rounded-xl border border-border bg-surface-3 py-2 text-center text-xs font-bold text-text-muted transition hover:border-border-hover hover:text-white"
        >
          Manage follows
        </Link>
        {empty ? (
          <p className="mt-3 text-xs text-text-faint">Nothing followed yet.</p>
        ) : (
          <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-y-contain pr-1">
            <div className="space-y-4">
              <SidebarSection
                label="Shows"
                items={shows}
                renderItem={(show) => {
                  const key = `show-${show.id}`;
                  const pending = pendingUnfollows.has(key);
                  return (
                    <li key={show.id} className={`flex items-center gap-2 text-xs transition-opacity ${pending ? "opacity-50" : ""}`}>
                      <Link to={`/shows/${show.id}`} className="flex min-w-0 flex-1 items-center gap-2 transition hover:opacity-80">
                        <PosterThumb src={show.poster_path} alt={show.name} isMovie={false} />
                        <span className="truncate font-semibold text-text">{show.name}</span>
                      </Link>
                      {pending ? (
                        <button
                          type="button"
                          onClick={() => onUndo("show", show.id)}
                          className="flex-shrink-0 rounded-full border border-border-hover bg-surface-3 px-2 py-0.5 text-xs font-bold text-text-muted transition hover:border-border-hover hover:text-white"
                        >
                          Undo
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUnfollowShow(show.id)}
                          className="flex-shrink-0 rounded-full border border-border bg-surface-3 p-1 text-text-dim transition hover:border-red-400 hover:text-red-300"
                          title="Unfollow"
                        >
                          <MinusIcon />
                        </button>
                      )}
                    </li>
                  );
                }}
              />
              <SidebarSection
                label="Movies"
                items={movies}
                renderItem={(movie) => {
                  const key = `movie-${movie.id}`;
                  const pending = pendingUnfollows.has(key);
                  return (
                    <li key={movie.id} className={`flex items-center gap-2 text-xs transition-opacity ${pending ? "opacity-50" : ""}`}>
                      <Link to={`/movies/${movie.id}`} className="flex min-w-0 flex-1 items-center gap-2 transition hover:opacity-80">
                        <PosterThumb src={movie.poster_path} alt={movie.title} isMovie={true} />
                        <span className="truncate font-semibold text-text">{movie.title}</span>
                      </Link>
                      {pending ? (
                        <button
                          type="button"
                          onClick={() => onUndo("movie", movie.id)}
                          className="flex-shrink-0 rounded-full border border-border-hover bg-surface-3 px-2 py-0.5 text-xs font-bold text-text-muted transition hover:border-border-hover hover:text-white"
                        >
                          Undo
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUnfollowMovie(movie.id)}
                          className="flex-shrink-0 rounded-full border border-border bg-surface-3 p-1 text-text-dim transition hover:border-red-400 hover:text-red-300"
                          title="Unfollow"
                        >
                          <MinusIcon />
                        </button>
                      )}
                    </li>
                  );
                }}
              />
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}


function ReleasesCalendarPage({ session }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [mobileView, setMobileView] = useState("list"); // "list" | "week" — phone only
  const [weekIdx, setWeekIdx] = useState(() => weekIndexOf(now.getFullYear(), now.getMonth() + 1, now));
  const [pendingUnfollows, setPendingUnfollows] = useState(new Map());
  const undoTimers = useRef({});

  const { visibleShows, visibleMovies, calendarEntries, isLoading, unfollowShow, unfollowMovie } = useCalendarData(session, year, month);
  const { tier } = useSubscription(session);
  // Compute overage live from the reactive follow arrays — instant, no extra RPC.
  const tierLimits = TIER_LIMITS[tier] ?? TIER_LIMITS.free;
  const isOverFollowLimit = (() => {
    if (!session || !tierLimits || tierLimits.type === "unlimited") return false;
    if (tierLimits.type === "combined") return visibleShows.length + visibleMovies.length > tierLimits.total;
    return visibleShows.length > tierLimits.shows || visibleMovies.length > tierLimits.movies;
  })();

  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;

  function handleSidebarUnfollow(type, id) {
    const key = `${type}-${id}`;
    clearTimeout(undoTimers.current[key]);
    setPendingUnfollows((m) => new Map(m).set(key, { type, id }));
    undoTimers.current[key] = setTimeout(() => {
      setPendingUnfollows((m) => { const n = new Map(m); n.delete(key); return n; });
      delete undoTimers.current[key];
      if (type === "show") unfollowShow(id);
      else unfollowMovie(id);
    }, 5000);
  }

  function handleUndo(type, id) {
    const key = `${type}-${id}`;
    clearTimeout(undoTimers.current[key]);
    delete undoTimers.current[key];
    setPendingUnfollows((m) => { const n = new Map(m); n.delete(key); return n; });
  }

  function prevMonth() {
    if (month === 1) { setMonth(12); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
  }

  function nextMonth() {
    if (month === 12) { setMonth(1); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
  }

  function goToCurrentMonth() {
    setYear(now.getFullYear());
    setMonth(now.getMonth() + 1);
  }

  const days = buildCalendarDays(year, month);
  const weeks = toWeeks(days);
  const safeWeekIdx = Math.min(Math.max(weekIdx, 0), weeks.length - 1);
  const weekDates = weekRowDates(weeks[safeWeekIdx]);
  const weekLabel = `${weekDates[0].toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${weekDates[6].toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  const showingThisWeek = weekDates.some((d) => toDateKey(d) === toDateKey(now));

  function prevWeek() {
    if (safeWeekIdx > 0) { setWeekIdx(safeWeekIdx - 1); return; }
    const pm = month === 1 ? 12 : month - 1;
    const py = month === 1 ? year - 1 : year;
    setYear(py); setMonth(pm);
    setWeekIdx(toWeeks(buildCalendarDays(py, pm)).length - 1);
  }

  function nextWeek() {
    if (safeWeekIdx < weeks.length - 1) { setWeekIdx(safeWeekIdx + 1); return; }
    const nm = month === 12 ? 1 : month + 1;
    const ny = month === 12 ? year + 1 : year;
    setYear(ny); setMonth(nm);
    setWeekIdx(0);
  }

  function goToThisWeek() {
    const ty = now.getFullYear();
    const tm = now.getMonth() + 1;
    setYear(ty); setMonth(tm);
    setWeekIdx(weekIndexOf(ty, tm, now));
  }

  const monthNav = (
    <div className="mb-5 flex items-center justify-between gap-4">
      <button
        onClick={prevMonth}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface-3 text-text-dim transition hover:border-border-hover hover:text-white"
      >
        <ChevronLeft />
      </button>

      <div className="flex flex-col items-center gap-2">
        <h2 className="text-xl font-extrabold text-white">
          {MONTH_NAMES[month - 1]} {year}
        </h2>
        <button
          onClick={goToCurrentMonth}
          disabled={isCurrentMonth}
          className="rounded-lg border border-border bg-surface-3 px-3 py-1 text-xs font-semibold text-text-muted transition hover:border-border-hover hover:text-white disabled:cursor-default disabled:opacity-30"
        >
          Today
        </button>
      </div>

      <button
        onClick={nextMonth}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface-3 text-text-dim transition hover:border-border-hover hover:text-white"
      >
        <ChevronRight />
      </button>
    </div>
  );

  return (
    <AppLayout session={session}>
      <PageHead
        title="Releases Calendar"
        description="Track upcoming movie and TV show release dates on the watchpapa releases calendar."
        path="/calendar"
      />
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 md:flex-row md:items-start">
        {/* Followed sidebar — left column on md+, below on mobile; list scrolls inside card */}
        <FollowedSidebar
          shows={visibleShows}
          movies={visibleMovies}
          onUnfollowShow={(id) => handleSidebarUnfollow("show", id)}
          onUnfollowMovie={(id) => handleSidebarUnfollow("movie", id)}
          pendingUnfollows={pendingUnfollows}
          onUndo={handleUndo}
          tier={tier}
        />

        {/* Calendar main — page scroll height follows calendar (columns align to start) */}
        <div className="order-1 min-w-0 flex-1 rounded-2xl border border-border/50 bg-surface-2 p-3 sm:p-4 md:order-2 md:p-5">
          {/* Month nav — desktop always; phone only in list view (week view has its own) */}
          <div className={mobileView === "week" ? "hidden md:block" : ""}>{monthNav}</div>


          {/* Follow overage gate — blocks calendar until user trims follows */}
          {isOverFollowLimit && (
            <div className="mb-4 flex flex-col items-center justify-center gap-4 rounded-2xl border border-amber-700/50 bg-amber-900/10 px-6 py-10 text-center">
              <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--color-amber-400)" strokeWidth="1.6" strokeLinecap="round">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <div>
                <p className="text-base font-semibold text-amber-300">You're over your follow limit</p>
                <p className="mt-1 text-sm text-amber-400/70">
                  {tierLimits.type === "combined"
                    ? `${visibleShows.length + visibleMovies.length} follows — your plan allows ${tierLimits.total}. Remove ${visibleShows.length + visibleMovies.length - tierLimits.total} to continue.`
                    : [
                        visibleShows.length > tierLimits.shows && `${visibleShows.length} shows (limit ${tierLimits.shows})`,
                        visibleMovies.length > tierLimits.movies && `${visibleMovies.length} movies (limit ${tierLimits.movies})`,
                      ].filter(Boolean).join(" · ")
                  }
                </p>
              </div>
              <Link
                to="/follows"
                className="rounded-xl border border-amber-700/60 bg-amber-900/20 px-5 py-2 text-sm font-semibold text-amber-300 transition hover:bg-amber-900/40 hover:text-amber-100"
              >
                Manage follows
              </Link>
            </div>
          )}

          {/* Grid view — always on md+ */}
          {!isOverFollowLimit && (
          <div className="hidden md:block">
            <GridView days={days} calendarEntries={calendarEntries} isLoading={isLoading} />
          </div>
          )}

          {/* Phone — agenda list or a one-week Mon–Sun view */}
          {!isOverFollowLimit && (
          <div className="md:hidden">
            <div className="mb-3 flex justify-center">
              <div className="inline-flex rounded-xl border border-border bg-surface-3 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMobileView("list")}
                  aria-pressed={mobileView === "list"}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    mobileView === "list" ? "bg-surface-4 text-white" : "text-text-muted"
                  }`}
                >
                  <ListIcon size={14} /> List
                </button>
                <button
                  type="button"
                  onClick={() => setMobileView("week")}
                  aria-pressed={mobileView === "week"}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    mobileView === "week" ? "bg-surface-4 text-white" : "text-text-muted"
                  }`}
                >
                  <CalendarIcon size={14} /> Week
                </button>
              </div>
            </div>

            {mobileView === "week" ? (
              <>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <button
                    onClick={prevWeek}
                    aria-label="Previous week"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface-3 text-text-dim transition hover:border-border-hover hover:text-white"
                  >
                    <ChevronLeft />
                  </button>
                  <div className="flex flex-col items-center gap-1.5">
                    <p className="text-sm font-extrabold text-white">{weekLabel}</p>
                    <button
                      onClick={goToThisWeek}
                      disabled={showingThisWeek}
                      className="rounded-lg border border-border bg-surface-3 px-3 py-1 text-xs font-semibold text-text-muted transition hover:border-border-hover hover:text-white disabled:cursor-default disabled:opacity-30"
                    >
                      This week
                    </button>
                  </div>
                  <button
                    onClick={nextWeek}
                    aria-label="Next week"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface-3 text-text-dim transition hover:border-border-hover hover:text-white"
                  >
                    <ChevronRight />
                  </button>
                </div>

                {isLoading ? (
                  <div className="space-y-1.5">
                    {Array.from({ length: 7 }).map((_, i) => (
                      <div key={i} className="h-14 animate-pulse rounded-xl bg-surface-3" />
                    ))}
                  </div>
                ) : (
                  <WeekView weekDates={weekDates} calendarEntries={calendarEntries} currentMonth={month} />
                )}
              </>
            ) : isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface-3" />
                ))}
              </div>
            ) : (
              <AgendaView year={year} month={month} calendarEntries={calendarEntries} />
            )}
          </div>
          )}
        </div>

      </div>
    </AppLayout>
  );
}

export default ReleasesCalendarPage;
