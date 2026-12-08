import { cn } from "../../../../lib/cn.js";

// "1 Account  2 About you": the steps of a multi-step auth flow, as text on a rule.
function StepIndicator({ steps, current }) {
  return (
    <ol className="mb-5 flex gap-6 border-b border-border" aria-label="Progress">
      {steps.map((label, i) => {
        const n = i + 1;
        const isCurrent = n === current;
        return (
          <li
            key={label}
            aria-current={isCurrent ? "step" : undefined}
            className={cn("-mb-px border-b-2 pb-2 text-sm font-semibold", isCurrent ? "border-ink text-white" : "border-transparent text-text-faint")}
          >
            <span className="mr-1.5 tabular-nums">{n < current ? "✓" : n}</span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}

export default StepIndicator;
