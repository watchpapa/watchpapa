import { cn } from "../../lib/cn.js";
import { splitDay } from "../../lib/dates.js";

// One day of a dated list: the date in the margin, what happened beside it.
// `note` goes under the date; `line` is an optional column between the two.
function DayRow({ date, note, line, children }) {
  const [dayAndMonth, year] = splitDay(date);
  return (
    <li className={cn("grid", line ? "grid-cols-[4rem_1.25rem_minmax(0,1fr)] sm:grid-cols-[7rem_2rem_minmax(0,1fr)]" : "grid-cols-[4rem_minmax(0,1fr)] gap-x-4 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-x-8")}>
      <div className="border-b border-border py-3">
        <h2 className="font-extrabold leading-tight text-white sm:text-lg">{dayAndMonth}</h2>
        <p className="text-xs text-text-muted">{year}</p>
        {note}
      </div>
      {line}
      <ul className="grid content-start gap-x-8 border-b border-border md:grid-cols-2 [&>li]:border-b-0">{children}</ul>
    </li>
  );
}

export default DayRow;
