// Heading of a block on the profile page: plain text, one weight, with an optional action on the right.
// (The app-wide SectionTitle stays as it is for the other pages.)
export function ProfileSectionHeading({ children, action }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="min-w-0 truncate text-base font-bold text-text-strong sm:text-lg">{children}</h2>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
