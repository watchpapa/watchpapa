import { Link } from "react-router-dom";
import Button from "../ui/Button.jsx";
import { ShareIcon } from "../icons/index.jsx";
import { cn } from "../../lib/cn.js";

const MILESTONES = [25, 50, 75, 100];

const milestoneText = ({ next, toNext, reached }) => {
  if (next === null) return "You have seen all one hundred.";
  const passed = reached.at(-1);
  const goal = `${toNext} more to reach ${next}.`;
  return passed ? `You passed ${passed}. ${goal}` : goal;
};

// How far the viewer is: the count, a bar marked at each milestone and the best
// title still to see.
export default function TopProgress({ progress, noun, pathOf, onShare }) {
  const { seen, reached, nextUnseen } = progress;
  return (
    <section aria-label="Your progress" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-lg text-text-muted">
          <span className="mr-2 text-5xl font-black tabular-nums tracking-tight text-white sm:text-6xl">{seen}</span>
          of 100 {noun} seen
        </p>
        <Button variant="secondary" size="sm" icon={ShareIcon} onClick={onShare}>
          Share
        </Button>
      </div>

      <div>
        <div role="progressbar" aria-valuenow={seen} aria-valuemin={0} aria-valuemax={100} className="relative h-3 bg-surface-3">
          <div className="h-full bg-ink" style={{ width: `${seen}%` }} />
          {MILESTONES.slice(0, -1).map((milestone) => (
            <span key={milestone} aria-hidden className="absolute inset-y-0 w-0.5 bg-bg" style={{ left: `${milestone}%` }} />
          ))}
        </div>
        <ol aria-label="Milestones" className="mt-1 grid grid-cols-4 text-right text-xs tabular-nums">
          {MILESTONES.map((milestone) => {
            const isReached = reached.includes(milestone);
            return (
              <li key={milestone} className={cn(isReached ? "font-bold text-white" : "text-text-muted")}>
                {milestone}
                {isReached && <span className="sr-only"> reached</span>}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="flex flex-wrap justify-between gap-x-8 gap-y-1 text-sm text-text-muted">
        <p>{milestoneText(progress)}</p>
        {nextUnseen && (
          <p>
            Next one for you: #{nextUnseen.rank},{" "}
            <Link to={pathOf(nextUnseen.title)} className="font-semibold text-white underline underline-offset-4">
              {nextUnseen.title.title}
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}
