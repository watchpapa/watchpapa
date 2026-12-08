import { Link } from "react-router-dom";
import Portrait from "./Portrait.jsx";
import { cn } from "../../lib/cn.js";

// Ruled rows of people in columns: the People chart (numbered) and search.
//   people — [{ id, name, photoPath, rank?, detail? }]
function PersonRows({ people, start, className }) {
  return (
    <ol start={start} className={cn("grid grid-cols-1 gap-x-8 border-t-2 border-ink sm:grid-cols-2 xl:grid-cols-4", className)}>
      {people.map(({ id, name, photoPath, rank, detail }) => (
        <li key={id} className="min-w-0 border-b border-border">
          <Link to={`/people/${id}`} className="group flex items-center gap-3 py-2 transition-colors hover:bg-surface-2">
            {rank != null && <span className="w-9 shrink-0 text-lg font-black tabular-nums text-text-muted">{rank}</span>}
            <Portrait photoPath={photoPath} size="w185" iconSize={18} className="h-16 w-12 shrink-0 rounded-sm" />
            <span className="min-w-0">
              <span className="block break-words font-bold leading-tight text-white underline-offset-4 group-hover:underline">{name}</span>
              {detail && <span className="block text-xs text-text-muted">{detail}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

export default PersonRows;
