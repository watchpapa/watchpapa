import { cn } from "../../lib/cn.js";

// A section on its heavy rule. `id` is the anchor the side nav scrolls to.
function SettingsSection({ id, title, description, children, className, danger = false }) {
  return (
    <section id={id} className={cn("scroll-mt-24 border-t-2 pt-3", danger ? "border-red-600" : "border-ink", className)}>
      <header className="pb-1">
        <h2 className={cn("text-xl font-extrabold tracking-tight", danger ? "text-red-300" : "text-white")}>{title}</h2>
        {description && <p className="mt-0.5 text-sm text-text-dim">{description}</p>}
      </header>
      <div className="divide-y divide-border">{children}</div>
    </section>
  );
}

export default SettingsSection;
