import { cn } from "../../lib/cn.js";

// Page title block: h1, optional eyebrow (a quiet lead-in line)/subtitle,
// an `actions` slot that wraps under the title on phones, and `children`
// for a toolbar row (search bar, filters) beneath. `ruled` sets the block on the
// heavy rule a page title sits on.
function PageHeader({ title, eyebrow, subtitle, actions, badge, children, size = "md", ruled = false, className }) {
  const titleClass = size === "lg"
    ? "text-2xl sm:text-3xl lg:text-4xl"
    : size === "sm"
      ? "text-lg sm:text-xl"
      : "text-xl sm:text-2xl lg:text-3xl";

  return (
    <header className={cn("mb-5 space-y-3 sm:mb-6", ruled && "border-b-2 border-ink pb-4", className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1">
          {eyebrow && <p className="mb-1 text-sm text-text-muted">{eyebrow}</p>}
          <h1 className={cn("flex min-w-0 items-center gap-2.5 break-words font-extrabold leading-tight tracking-tight text-white", titleClass)}>
            <span className="min-w-0">{title}</span>
            {badge}
          </h1>
          {subtitle && <p className="mt-1.5 max-w-prose text-sm text-text-dim">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

export default PageHeader;
