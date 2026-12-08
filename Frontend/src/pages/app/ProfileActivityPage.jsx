import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import PillTabs from "../../components/ui/PillTabs.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import LoadMoreButton from "../../components/ui/LoadMoreButton.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import { useProfileData } from "../../features/profile/hooks/useProfileData.js";
import { useProfileActivity } from "../../features/profile/hooks/useProfileActivity.js";
import { hydrateRow } from "../../features/profile/hooks/useProfileRatings.js";
import { useContentBatch } from "../../features/content/hooks/useContentBatch.js";
import { itemFromRow } from "../../features/content/lib/keys.js";
import { ProfileActivityRow } from "../../components/profile/ProfileActivityRow.jsx";
import { ACTIVITY_VIEWS, ACTIVITY_VIEW_TABS } from "../../lib/activityViews.js";
import { groupByDay } from "../../lib/watchActivity.js";
import DayRow from "../../components/ui/DayRow.jsx";
import { cn } from "../../lib/cn.js";
import { LockIcon, UserIcon } from "../../components/icons/index.jsx";

const PAGE_SIZE = 100;

function ActivitySkeletons() {
  return (
    <div className="pt-2">
      {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="my-3 h-[84px]" />)}
    </div>
  );
}

// The piece of a streak's line beside one day: it opens at the newest day, closes
// at the day the streak started and runs through the days between.
function StreakLine({ day }) {
  if (!day.streak) return <span aria-hidden />;
  return (
    <span className="relative" aria-hidden>
      <span className={cn("absolute left-1/2 w-0.5 bg-ink", day.isNewestOfStreak ? "top-4" : "top-0", day.isStartOfStreak ? "bottom-4" : "bottom-0")} />
      {day.isNewestOfStreak && <span className="absolute right-1/2 top-4 h-0.5 w-2 bg-ink" />}
      {day.isStartOfStreak && <span className="absolute bottom-4 right-1/2 h-0.5 w-2 bg-ink" />}
    </span>
  );
}

// One day: its date, the streak line and what happened.
function ActivityDay({ day, cards }) {
  const note = day.isNewestOfStreak && (
    <p className="mt-3 text-xs font-bold leading-tight text-white">
      {day.streak.length}-day streak
      {day.streak.isCurrent && <span className="block font-normal text-text-muted">Still going</span>}
    </p>
  );
  return (
    <DayRow date={day.date} note={note} line={<StreakLine day={day} />}>
      {day.entries.map((entry) => <ProfileActivityRow key={entry.id} entry={hydrateRow(entry, cards)} isDated={false} />)}
    </DayRow>
  );
}

function countLine(shown, total) {
  if (shown < total) return `${shown} of ${total} shown`;
  return `${total} ${total === 1 ? "entry" : "entries"}`;
}

// Everything a user rated and, on your own profile, watched.
function ProfileActivityPage({ session }) {
  const { username } = useParams();
  const { profile, isOwn, canViewRatings, loading, notFound } = useProfileData(username, session);
  const activity = useProfileActivity({
    ratingsOf: canViewRatings ? profile?.id : null,
    watchesOf: isOwn ? profile?.id : null,
    isComplete: true,
  });
  const [view, setView] = useState("all");
  const [limit, setLimit] = useState(PAGE_SIZE);

  // Someone else's activity is ratings only, so there is nothing to choose between.
  const { keeps, empty } = ACTIVITY_VIEWS[isOwn ? view : "rated"];
  const matching = useMemo(() => activity.entries.filter(keeps), [activity.entries, keeps]);
  const shown = useMemo(() => matching.slice(0, limit), [matching, limit]);
  const { cards, loading: cardsLoading } = useContentBatch(useMemo(() => shown.map(itemFromRow), [shown]));

  const chooseView = (next) => {
    setView(next);
    setLimit(PAGE_SIZE);
  };

  const breadcrumbs = [{ label: username, to: `/u/${username}` }, { label: "Activity" }];

  if (loading) {
    return (
      <AppLayout session={session} breadcrumbs={breadcrumbs}>
        <PageContainer width="reading" className="space-y-6" aria-busy="true">
          <Skeleton className="h-10 w-56" />
          <ActivitySkeletons />
        </PageContainer>
      </AppLayout>
    );
  }

  if (notFound || !profile) {
    return (
      <AppLayout session={session}>
        <EmptyState icon={UserIcon} title="Profile not found" description={`@${username} doesn't exist.`} />
      </AppLayout>
    );
  }

  return (
    <AppLayout session={session} breadcrumbs={breadcrumbs}>
      <PageHead
        title={`${profile.username} — Activity — watchpapa`}
        description={`${profile.username}'s activity on watchpapa.`}
        path={`/u/${profile.username}/activity`}
        noindex
      />

      <PageContainer width="reading">
        <PageHeader
          title={isOwn ? "Your activity" : `@${username}’s activity`}
          subtitle={matching.length > 0 ? countLine(shown.length, matching.length) : null}
          size="lg"
          ruled
        />

        {!canViewRatings ? (
          <EmptyState icon={LockIcon} title="This account is private" description={`Observe @${profile.username} to see their activity once your request is accepted.`} />
        ) : (
          <>
            {isOwn && <PillTabs aria-label="Activity type" tabs={ACTIVITY_VIEW_TABS} value={view} onChange={chooseView} />}
            {activity.loading || (cardsLoading && Object.keys(cards).length === 0 && shown.length > 0) ? (
              <ActivitySkeletons />
            ) : shown.length === 0 ? (
              <EmptyState compact title={empty} />
            ) : (
              <>
                {/* Streaks are runs of watching, so the ratings view has none. */}
                <ol>
                  {groupByDay(shown, view === "rated" ? [] : activity.streaks).map((day) => <ActivityDay key={day.date} day={day} cards={cards} />)}
                </ol>
                <LoadMoreButton onClick={() => setLimit((n) => n + PAGE_SIZE)} hasMore={shown.length < matching.length} className="pt-6" />
              </>
            )}
          </>
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default ProfileActivityPage;
