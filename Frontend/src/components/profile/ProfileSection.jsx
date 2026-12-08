// Heading of a block on the profile page, on the heavy rule a section starts with,
// with an optional action on the right.
export function ProfileSectionHeading({ children, action }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3 border-t-2 border-ink pt-3">
      <h2 className="min-w-0 truncate text-xl font-extrabold tracking-tight text-white">{children}</h2>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
