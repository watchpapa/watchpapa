import { cn } from "../../lib/cn.js";

function EmptyState({ icon: Icon, title, description, action, className, compact = false }) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", compact ? "py-8" : "py-14 sm:py-20", className)}>
      {Icon && (
        <div className="mb-3 text-text-muted">
          <Icon size={28} />
        </div>
      )}
      {title && <p className="text-base font-semibold text-text">{title}</p>}
      {description && <p className="mt-1 max-w-sm text-sm text-text-faint">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export default EmptyState;
