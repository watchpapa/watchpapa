import { useMemo, useState } from "react";
import Button from "../ui/Button.jsx";
import EmptyState from "../ui/EmptyState.jsx";
import PillTabs from "../ui/PillTabs.jsx";
import { Skeleton } from "../ui/Skeleton.jsx";
import { ChevronRightIcon } from "../icons/index.jsx";
import { useContentBatch } from "../../features/content/hooks/useContentBatch.js";
import { itemFromRow } from "../../features/content/lib/keys.js";
import { hydrateRow } from "../../features/profile/hooks/useProfileRatings.js";
import { ACTIVITY_GRID, ProfileActivityRow } from "./ProfileActivityRow.jsx";
import { ProfileSectionHeading } from "./ProfileSection.jsx";
import { ACTIVITY_VIEWS, ACTIVITY_VIEW_TABS } from "../../lib/activityViews.js";

const SHOWN = 12;

// The newest ratings and, on your own profile, watches.
export function ProfileActivity({ activity, isOwn, username }) {
  const [view, setView] = useState("all");
  // Someone else's profile has ratings only, so there is nothing to choose between.
  const { keeps, empty } = ACTIVITY_VIEWS[isOwn ? view : "rated"];

  const shown = useMemo(() => activity.entries.filter(keeps).slice(0, SHOWN), [activity.entries, keeps]);
  const { cards, loading: cardsLoading } = useContentBatch(useMemo(() => shown.map(itemFromRow), [shown]));
  const isLoading = activity.loading || (cardsLoading && shown.length > 0 && Object.keys(cards).length === 0);

  return (
    <section>
      <ProfileSectionHeading
        action={
          <span className="flex gap-1">
            {isOwn && <Button to={`/u/${username}/activity`} variant="ghost" size="xs" iconRight={ChevronRightIcon}>All activity</Button>}
            <Button to={`/u/${username}/ratings`} variant="ghost" size="xs" iconRight={ChevronRightIcon}>All ratings</Button>
          </span>
        }
      >
        Recent activity
      </ProfileSectionHeading>
      {isOwn && (
        <PillTabs
          aria-label="Activity type"
          size="sm"
          tabs={ACTIVITY_VIEW_TABS}
          value={view}
          onChange={setView}
        />
      )}
      {isLoading ? (
        <div className={ACTIVITY_GRID}>
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="my-3 h-[84px]" />)}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState compact title={empty} />
      ) : (
        <ul className={ACTIVITY_GRID}>
          {shown.map((entry) => <ProfileActivityRow key={entry.id} entry={hydrateRow(entry, cards)} />)}
        </ul>
      )}
    </section>
  );
}
