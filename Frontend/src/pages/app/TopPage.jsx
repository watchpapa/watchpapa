import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import PillTabs from "../../components/ui/PillTabs.jsx";
import Button from "../../components/ui/Button.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import AuthPromptModal from "../../components/AuthPromptModal.jsx";
import TopRow from "../../components/top/TopRow.jsx";
import TopProgress from "../../components/top/TopProgress.jsx";
import TopShareModal from "../../components/top/TopShareModal.jsx";
import NotFoundPage from "./NotFoundPage.jsx";
import { useContent } from "../../features/content/hooks/useContent.js";
import { useTopDiary } from "../../features/top/hooks/useTopDiary.js";
import { TOP_KINDS, topApiPath } from "../../features/top/topKinds.js";
import { topEntries, topProgress } from "../../lib/topList.js";
import { useSearchParamState } from "../../hooks/index.js";

const KIND_TABS = [
  { value: "movies", label: "Movies" },
  { value: "shows", label: "Shows" },
];

const FILTERS = {
  all: { label: "All", matches: () => true },
  unseen: { label: "Not seen", matches: (entry) => !entry.isSeen },
  seen: { label: "Seen", matches: (entry) => entry.isSeen },
};

function TopList({ kind, session }) {
  const { mediaType, noun, heading, pathOf } = TOP_KINDS[kind];
  const navigate = useNavigate();
  const [filter, setFilter] = useSearchParamState("filter", "all");
  const [isAuthPromptOpen, setAuthPromptOpen] = useState(false);
  const [isSharing, setSharing] = useState(false);
  const { data, loading, error, reload } = useContent(topApiPath(kind));
  const titles = useMemo(() => data?.results ?? [], [data]);
  const { diary, isReady, hasFailed, hasSaveFailed, pendingId, markSeen, undoSeen, listTitle } = useTopDiary(mediaType, titles, session);

  const entries = useMemo(() => topEntries(titles, diary), [titles, diary]);
  const progress = useMemo(() => topProgress(entries), [entries]);
  const shownFilter = isReady && FILTERS[filter] ? filter : "all";
  const shown = entries.filter(FILTERS[shownFilter].matches);
  const filterTabs = Object.entries(FILTERS).map(([value, { label, matches }]) => ({ value, label, count: entries.filter(matches).length }));

  // Signed out, every action asks to sign in; before the record is read, none acts.
  const act = (write) => () => {
    if (!session) setAuthPromptOpen(true);
    else if (isReady && pendingId === null) write();
  };

  return (
    <AppLayout session={session}>
      <PageHead title={heading} description={`The 100 best rated ${noun} of all time, and how many of them you have seen.`} path={`/top/${kind}`} />
      <PageContainer className="space-y-8">
        <PageHeader title="Top 100" size="lg" subtitle="The best rated of all time on TMDB, updated once a day." ruled>
          <PillTabs aria-label="Movies or shows" tabs={KIND_TABS} value={kind} onChange={(value) => navigate(`/top/${value}`)} size="lg" className="-mb-4 border-b-0" />
        </PageHeader>

        {error && <ErrorNote onRetry={reload}>The list could not be loaded.</ErrorNote>}
        {loading && <Skeleton className="h-96 w-full" />}

        {titles.length > 0 && (
          <>
            {!session && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-text-muted">Sign in to see how many of these you have seen.</p>
                <Button to="/login" size="sm">
                  Sign in
                </Button>
              </div>
            )}
            {hasFailed && <ErrorNote>Your ratings and watches could not be loaded.</ErrorNote>}
            {hasSaveFailed && <ErrorNote>That did not save. Try again.</ErrorNote>}
            {isReady && <TopProgress progress={progress} noun={noun} pathOf={pathOf} onShare={() => setSharing(true)} />}

            <div>
              {isReady && <PillTabs aria-label="Which titles" tabs={filterTabs} value={shownFilter} onChange={setFilter} />}
              <ol aria-label={heading} className="grid lg:grid-cols-2 lg:gap-x-10">
                {shown.map((entry) => (
                  <TopRow
                    key={entry.title.id}
                    entry={entry}
                    path={pathOf(entry.title)}
                    isListed={diary.listedIds.has(entry.title.id)}
                    isPending={pendingId === entry.title.id}
                    onMarkSeen={act(() => markSeen(entry.title.id))}
                    onUndo={act(() => undoSeen(entry.title.id, entry.undatedId))}
                    onList={act(() => listTitle(entry.title.id))}
                  />
                ))}
              </ol>
              {shown.length === 0 && <p className="py-6 text-text-muted">{shownFilter === "seen" ? "None seen yet." : "Nothing left to see."}</p>}
            </div>
          </>
        )}
      </PageContainer>
      {isAuthPromptOpen && <AuthPromptModal onClose={() => setAuthPromptOpen(false)} />}
      {isSharing && <TopShareModal kind={kind} entries={entries} onClose={() => setSharing(false)} />}
    </AppLayout>
  );
}

function TopPage({ session }) {
  const { kind } = useParams();
  if (!TOP_KINDS[kind]) return <NotFoundPage session={session} />;
  // Keyed, so switching lists starts the new one from nothing.
  return <TopList key={kind} kind={kind} session={session} />;
}

export default TopPage;
