import { cn } from "../../lib/cn.js";

// A long page lists its sections at the top, like a table of contents. Each
// entry's `id` is the element to jump to; give that element `scroll-mt-20` so
// it clears the sticky header.
function JumpIndex({ label, entries, className }) {
  return (
    // The height is held while the sections load, so nothing below jumps.
    <nav aria-label={label} className={cn("scrollbar-none flex min-h-9 gap-x-4 overflow-x-auto md:flex-wrap md:overflow-visible", className)}>
      {entries.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          onClick={() => document.getElementById(id)?.scrollIntoView()}
          className="shrink-0 py-1.5 text-sm font-semibold text-text-muted underline-offset-4 hover:text-white hover:underline"
        >
          {name}
        </button>
      ))}
    </nav>
  );
}

export default JumpIndex;
