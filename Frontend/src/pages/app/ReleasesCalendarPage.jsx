import { useRef, useState } from "react";

import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import PillTabs from "../../components/ui/PillTabs.jsx";
import Button from "../../components/ui/Button.jsx";
import IconButton from "../../components/ui/IconButton.jsx";
import MonthGrid from "../../components/calendar/MonthGrid.jsx";
import DayRows from "../../components/calendar/DayRows.jsx";
import FollowedList from "../../components/calendar/FollowedList.jsx";
import { useCalendarData } from "../../features/calendar/hooks/useCalendarData.js";
import { FOLLOW_LIMITS, followUsage } from "../../lib/followLimits.js";
import { useSubscription } from "../../features/subscription/hooks/useSubscription.js";
import { MONTH_NAMES, buildCalendarDays, toDateKey, toWeeks, weekIndexOf, weekRowDates } from "../../lib/calendarDays.js";
import { ChevronLeftIcon, ChevronRightIcon } from "../../components/icons/index.jsx";

const PHONE_VIEWS = [
  { value: "list", label: "List" },
  { value: "week", label: "Week" },
];

function Stepper({ previousLabel, nextLabel, todayLabel, onPrevious, onNext, onToday, isToday }) {
  return (
    <div className="flex items-center gap-2">
      <IconButton label={previousLabel} onClick={onPrevious} variant="outline"><ChevronLeftIcon size={18} /></IconButton>
      <Button variant="outline" size="sm" onClick={onToday} disabled={isToday}>{todayLabel}</Button>
      <IconButton label={nextLabel} onClick={onNext} variant="outline"><ChevronRightIcon size={18} /></IconButton>
    </div>
  );
}

function OverLimitNotice({ limits, showCount, movieCount }) {
  const over = limits.type === "combined"
    ? [`${showCount + movieCount} follows, and your plan allows ${limits.total}.`]
    : [
        showCount > limits.shows && `${showCount} shows, and your plan allows ${limits.shows}.`,
        movieCount > limits.movies && `${movieCount} movies, and your plan allows ${limits.movies}.`,
      ].filter(Boolean);

  return (
    <div className="border-t-2 border-amber-500 pt-4">
      <p className="text-xl font-extrabold text-amber-300">You&rsquo;re over your follow limit</p>
      {over.map((line) => <p key={line} className="mt-1 text-sm text-text">{line}</p>)}
      <p className="mt-1 text-sm text-text-muted">Unfollow some titles to see the calendar again.</p>
      <Button to="/follows" size="sm" className="mt-4">Manage follows</Button>
    </div>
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
  const tierLimits = FOLLOW_LIMITS[tier] ?? FOLLOW_LIMITS.free;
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

  const followed = [
    ...visibleShows.map((show) => ({ type: "show", id: show.id, title: show.name, posterPath: show.poster_path, nsfw: show.nsfw, to: `/shows/${show.id}` })),
    ...visibleMovies.map((movie) => ({ type: "movie", id: movie.id, title: movie.title, posterPath: movie.poster_path, nsfw: movie.nsfw, to: `/movies/${movie.id}` })),
  ];
  const isWeekView = mobileView === "week";
  const monthDays = days.filter(Boolean).map((date) => ({ date, entries: calendarEntries[toDateKey(date)] ?? [] }));
  const listDays = monthDays.filter((day) => day.entries.length > 0);
  // The data is month-scoped, so a week's days outside the month stay empty.
  const weekDays = weekDates.map((date) => ({ date, entries: date.getMonth() + 1 === month ? calendarEntries[toDateKey(date)] ?? [] : [] }));

  return (
    <AppLayout session={session}>
      <PageHead
        title="Releases Calendar"
        description="Track upcoming movie and TV show release dates on the watchpapa releases calendar."
        path="/calendar"
      />
      <PageContainer width="wide" className="space-y-6">
        <PageHeader
          title={`${MONTH_NAMES[month - 1]} ${year}`}
          subtitle="Releases Radar"
          size="lg"
          ruled
          actions={
            // The phone's week view steps by week instead, below.
            <div className={isWeekView ? "hidden md:block" : ""}>
              <Stepper previousLabel="Previous month" nextLabel="Next month" todayLabel="Today" onPrevious={prevMonth} onNext={nextMonth} onToday={goToCurrentMonth} isToday={isCurrentMonth} />
            </div>
          }
        />

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            {isOverFollowLimit ? (
              <OverLimitNotice limits={tierLimits} showCount={visibleShows.length} movieCount={visibleMovies.length} />
            ) : (
              <>
                <div className="hidden md:block">
                  <MonthGrid days={days} calendarEntries={calendarEntries} isLoading={isLoading} />
                </div>
                <div className="space-y-4 md:hidden">
                  <PillTabs aria-label="Calendar view" tabs={PHONE_VIEWS} value={mobileView} onChange={setMobileView} />
                  {isWeekView && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm font-extrabold text-white">{weekLabel}</p>
                      <Stepper previousLabel="Previous week" nextLabel="Next week" todayLabel="This week" onPrevious={prevWeek} onNext={nextWeek} onToday={goToThisWeek} isToday={showingThisWeek} />
                    </div>
                  )}
                  {isLoading ? (
                    <div className="space-y-2">
                      {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-14 animate-pulse rounded bg-surface-3" />)}
                    </div>
                  ) : isWeekView ? (
                    <DayRows days={weekDays} />
                  ) : listDays.length > 0 ? (
                    <DayRows days={listDays} />
                  ) : (
                    <p className="py-10 text-center text-sm text-text-muted">No releases this month.</p>
                  )}
                </div>
              </>
            )}
          </div>

          <FollowedList
            items={followed}
            usage={followUsage(tierLimits, visibleShows.length, visibleMovies.length)}
            pending={pendingUnfollows}
            onUnfollow={handleSidebarUnfollow}
            onUndo={handleUndo}
          />
        </div>
      </PageContainer>
    </AppLayout>
  );
}

export default ReleasesCalendarPage;
