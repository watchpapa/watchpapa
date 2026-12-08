import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import SectionTitle from "../../components/ui/SectionTitle.jsx";
import Input from "../../components/ui/Input.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import { SkeletonLines } from "../../components/ui/Skeleton.jsx";
import { useUserSearch } from "../../features/observe/hooks/useUserSearch.js";
import { useObserveList } from "../../features/observe/hooks/useObserveList.js";
import { UserList } from "../../components/observe/UserResultRow.jsx";
import { SearchIcon } from "../../components/icons/index.jsx";

function UserSearchPage({ session }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [value, setValue] = useState(searchParams.get("q") ?? "");
  const { results, loading, status } = useUserSearch(value);
  // Shown before anything is typed, so the page opens on something.
  const { list: observed } = useObserveList(session?.user?.id, "observing");
  const isSearching = value.trim().length > 0;

  const handleChange = (e) => {
    const v = e.target.value;
    setValue(v);
    const next = new URLSearchParams(searchParams);
    if (v) next.set("q", v);
    else next.delete("q");
    setSearchParams(next, { replace: true });
  };

  return (
    <AppLayout session={session} breadcrumbs={[{ label: "Find people" }]}>
      <PageHead title="Find people" description="Search for people to observe on watchpapa." path="/users" noindex />
      <PageContainer width="reading">
        <PageHeader size="lg" ruled title="Find people" subtitle="Search by username and observe other watchers.">
          <div className="relative">
            <SearchIcon size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-faint" />
            <Input value={value} onChange={handleChange} autoFocus placeholder="Search usernames…" className="rounded-sm pl-11" aria-label="Search usernames" />
          </div>
        </PageHeader>
        {isSearching ? (
          <>
            {loading && results.length === 0 && <SkeletonLines lines={6} />}
            {status === "done" && results.length === 0 && <EmptyState title="No users found" />}
            <UserList users={results} session={session} />
          </>
        ) : observed.length > 0 && (
          <section>
            <SectionTitle count={observed.length}>People you observe</SectionTitle>
            <UserList users={observed} session={session} />
          </section>
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default UserSearchPage;
