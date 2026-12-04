import { useId } from "react";
import { cn } from "../../lib/cn.js";
import { flameLevel } from "../../lib/streakFlame.js";

// Decorative: the number next to it carries the meaning, so the drawing is hidden from screen readers.
export function StreakFlame({ days, className }) {
  const level = flameLevel(days);
  const isLit = level.name !== "cold";
  const gradientId = useId();

  return (
    <span className={cn("relative inline-flex shrink-0 items-end justify-center", level.box, className)} aria-hidden>
      {isLit && <span className="absolute inset-x-0 bottom-0 h-3/4 rounded-full bg-fire/30 blur-xl" />}
      <svg
        viewBox="0 0 24 32"
        className={cn("relative h-full w-full origin-bottom", isLit && "motion-safe:animate-flame-flicker")}
        data-flame-level={level.name}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" style={{ stopColor: "var(--color-fire)" }} />
            <stop offset="1" style={{ stopColor: "var(--color-fire-deep)" }} />
          </linearGradient>
        </defs>
        <path
          d="M12 1c1 4.5 6.5 8 6.5 15a6.5 6.5 0 0 1-13 0c0-3 1.4-5 2.6-6.5.3 2 1.2 3 2.2 3.4C10 9 10.4 5 12 1z"
          fill={isLit ? `url(#${gradientId})` : undefined}
          className={isLit ? undefined : "fill-border-strong"}
        />
        <path
          d="M12 18c.8 1.8 2.8 3 2.8 5a2.8 2.8 0 0 1-5.6 0c0-1.2.6-2.1 1.2-2.8.4.8.9 1.1 1.2 1.1-.2-1.1-.1-2.2.4-3.3z"
          className={isLit ? "fill-fire-core" : "fill-surface-4"}
        />
      </svg>
    </span>
  );
}
