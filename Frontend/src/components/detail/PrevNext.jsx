import { Link } from "react-router-dom";
import { cn } from "../../lib/cn.js";
import { ChevronLeftIcon, ChevronRightIcon } from "../icons/index.jsx";

function Neighbour({ item, label, isNext }) {
  const Icon = isNext ? ChevronRightIcon : ChevronLeftIcon;
  return (
    <Link to={item.to} className={cn("group flex min-w-0 items-center gap-3 py-3", isNext && "col-start-2 flex-row-reverse text-right")}>
      <Icon size={18} className="shrink-0 text-text-muted" />
      <span className="min-w-0">
        <span className="block text-xs text-text-muted">{label}</span>
        <span className="line-clamp-2 text-sm font-bold text-white underline-offset-4 group-hover:underline">{item.title}</span>
      </span>
    </Link>
  );
}

// The season or episode before and after, as a ruled strip. `previous` and
// `next` are { to, title } or null; `noun` is "season" or "episode".
function PrevNext({ previous, next, noun }) {
  if (!previous && !next) return null;
  return (
    <nav aria-label={`Other ${noun}s`} className="grid grid-cols-2 gap-6 border-y border-border">
      {previous && <Neighbour item={previous} label={`Previous ${noun}`} />}
      {next && <Neighbour item={next} label={`Next ${noun}`} isNext />}
    </nav>
  );
}

export default PrevNext;
