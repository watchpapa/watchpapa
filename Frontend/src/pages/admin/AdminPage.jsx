import { NavLink, Outlet, useLocation } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import { cn } from "../../lib/cn.js";

const NAV = [
  { section: "Overview", links: [{ to: "/admin", label: "Stats", end: true }, { to: "/admin/early-adopters", label: "Early adopters" }] },
  { section: "Users", links: [{ to: "/admin/users", label: "User lookup" }, { to: "/admin/referrals", label: "Referrals" }, { to: "/admin/staff", label: "Staff" }] },
  { section: "Rewards", links: [{ to: "/admin/reward-codes", label: "Reward codes" }, { to: "/admin/tier-rewards", label: "Tier rewards" }] },
  { section: "Content", links: [{ to: "/admin/catalog-stats", label: "Catalog stats" }, { to: "/admin/announcements", label: "Announcements" }] },
  { section: "Logs", links: [{ to: "/admin/audit-log", label: "Audit log" }] },
];

const linkClass = ({ isActive }) =>
  cn(
    "block whitespace-nowrap border-b-2 py-2 text-sm font-semibold transition-colors focus-visible:-outline-offset-2 lg:border-b-0 lg:border-l-2 lg:pl-3",
    isActive ? "border-ink text-white" : "border-transparent text-text-muted hover:text-white",
  );

// Admin shell: a grouped list of sections beside the page from `lg`, a scrolling
// strip of tabs below.
function AdminPage({ session }) {
  const { pathname } = useLocation();
  const current = NAV.flatMap((g) => g.links).find((l) => (l.end ? pathname === l.to : pathname.startsWith(l.to)));

  return (
    <AppLayout session={session} breadcrumbs={[{ label: "Admin", to: "/admin" }, ...(current && current.to !== "/admin" ? [{ label: current.label }] : [])]}>
      <PageContainer width="wide" className="flex flex-col gap-5 lg:flex-row lg:gap-10">
        <nav aria-label="Admin sections" className="lg:w-44 lg:shrink-0">
          <div className="scrollbar-none -mx-3 flex gap-5 overflow-x-auto border-b border-border px-3 sm:-mx-5 sm:px-5 lg:sticky lg:top-20 lg:mx-0 lg:flex-col lg:overflow-visible lg:border-b-0 lg:px-0">
            {NAV.map(({ section, links }) => (
              <div key={section} className="contents lg:block">
                <p className="hidden pb-1 text-xs text-text-muted lg:block">{section}</p>
                <ul className="contents lg:block">
                  {links.map(({ to, label, end }) => (
                    <li key={to} className="shrink-0"><NavLink to={to} end={end} className={linkClass}>{label}</NavLink></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </PageContainer>
    </AppLayout>
  );
}

export default AdminPage;
