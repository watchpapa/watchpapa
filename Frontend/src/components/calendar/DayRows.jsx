import CalendarEntry from "./CalendarEntry.jsx";
import { collapseEntries, toDateKey } from "../../lib/calendarDays.js";
import { cn } from "../../lib/cn.js";

// Days as ruled rows with the date in the margin: the phone's list and week.
//   days — [{ date, entries }]
function DayRows({ days }) {
  const today = toDateKey(new Date());
  return (
    <ol className="border-t-2 border-ink">
      {days.map(({ date, entries }) => {
        const isToday = toDateKey(date) === today;
        return (
          <li key={toDateKey(date)} className={cn("flex gap-4 border-b border-border py-3", isToday && "bg-surface-2")}>
            <time dateTime={toDateKey(date)} className="w-16 shrink-0 text-[15px] font-extrabold tabular-nums text-white">
              {date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
              <span className="block text-xs font-normal text-text-muted">
                {isToday ? "Today" : date.toLocaleDateString("en-GB", { weekday: "short" })}
              </span>
            </time>
            <div className="min-w-0 flex-1 space-y-2">
              {entries.length > 0 ? (
                collapseEntries(entries).map((entry, i) => <CalendarEntry key={i} entry={entry} />)
              ) : (
                <p className="text-xs text-text-faint">Nothing out</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default DayRows;
