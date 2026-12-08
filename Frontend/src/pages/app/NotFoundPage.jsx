import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import SearchBar from "../../components/home/SearchBar.jsx";
import { ChevronRightIcon } from "../../components/icons/index.jsx";

// Links only, no content request: crawlers hit this page with every wrong address.
const PLACES = [
  { to: "/", label: "Home", hint: "What is popular and coming soon." },
  { to: "/movies", label: "Movies", hint: "In cinemas, coming soon and by genre." },
  { to: "/shows", label: "Shows", hint: "On the air, coming soon and by genre." },
  { to: "/people", label: "People", hint: "Actors and directors people are looking up." },
  { to: "/collections", label: "Collections", hint: "Franchises and series of films." },
];

// Catch-all route element. The Cloudflare Pages Function (functions/_middleware.js)
// also serves this same SPA shell with a real HTTP 404 status for URLs it doesn't
// recognize — this component is what actually renders in that case.
function NotFoundPage({ session }) {
  const { pathname } = useLocation();
  const [search, setSearch] = useState("");

  return (
    <AppLayout session={session}>
      <PageHead noindex title="Page not found" path={pathname} />
      <PageContainer width="reading">
        <PageHeader size="lg" ruled title="Page not found" subtitle="That page doesn’t exist or may have moved. Search for what you were after, or start from one of these.">
          <SearchBar value={search} onChange={(e) => setSearch(e.target.value)} maxWidthClass="max-w-none" />
        </PageHeader>
        <ul>
          {PLACES.map(({ to, label, hint }) => (
            <li key={to} className="border-b border-border">
              <Link to={to} className="group flex items-center justify-between gap-4 py-4">
                <span className="min-w-0">
                  <span className="block text-lg font-extrabold text-white underline-offset-4 group-hover:underline">{label}</span>
                  <span className="block text-sm text-text-muted">{hint}</span>
                </span>
                <ChevronRightIcon className="shrink-0 text-text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </PageContainer>
    </AppLayout>
  );
}

export default NotFoundPage;
