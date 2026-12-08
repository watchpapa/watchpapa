import CalendarEntry from "./CalendarEntry.jsx";
import { collapseEntries, toDateKey } from "../../lib/calendarDays.js";
import { cn } from "../../lib/cn.js";

const DAY_LABELS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function DayCell({ date, entries, isToday, isLoading }) {
  return (
    <div className={cn("min-h-[112px] min-w-0 border-b border-r border-border p-2", isToday && "bg-surface-2")}>
      {date && (
        <>
          <p className="mb-2">
            <span className={cn("inline-flex h-6 min-w-6 items-center justify-center rounded-sm px-1 text-sm font-extrabold tabular-nums", isToday ? "bg-ink text-on-ink" : "text-text-muted")}>
              {date.getDate()}
            </span>
          </p>
          {isLoading ? (
            <div className="h-3 w-3/4 animate-pulse rounded bg-surface-3" aria-hidden />
          ) : (
            <div className="space-y-2">
              {collapseEntries(entries).map((entry, i) => <CalendarEntry key={i} entry={entry} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// A printed month: ruled squares, today marked on its number.
function MonthGrid({ days, calendarEntries, isLoading }) {
  const today = toDateKey(new Date());
  return (
    <div>
      <div className="grid grid-cols-7 border-b-2 border-ink">
        {DAY_LABELS.map((day) => (
          <p key={day} className="px-2 pb-2 text-xs font-bold text-text-muted">
            <span className="hidden xl:inline">{day}</span>
            <span className="xl:hidden">{day.slice(0, 3)}</span>
          </p>
        ))}
      </div>
      <div className="grid grid-cols-7 border-l border-border">
        {days.map((date, i) => {
          const key = date ? toDateKey(date) : `empty-${i}`;
          return <DayCell key={key} date={date} entries={calendarEntries[key] ?? []} isToday={key === today} isLoading={isLoading} />;
        })}
      </div>
    </div>
  );
}

export default MonthGrid;
