import { cn } from "../../lib/cn.js";

// Section heading (MediaRow / MediaGrid): bold type is enough to open a section.
function SectionTitle({ as: Tag = "h2", children, count, action, className, size = "md" }) {
  return (
    <div className={cn("mb-3 flex items-baseline justify-between gap-3", className)}>
      <Tag className={cn("flex min-w-0 items-baseline font-extrabold tracking-tight text-white", size === "lg" ? "text-xl sm:text-2xl" : "text-lg")}>
        <span className="truncate">{children}</span>
        {count != null && <span className="ml-2 shrink-0 text-sm font-normal text-text-faint">{count}</span>}
      </Tag>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export default SectionTitle;
