import { Link } from "react-router-dom";
import { ProfileSectionHeading } from "./ProfileSection.jsx";
import { useContent } from "../../features/content/hooks/useContent.js";
import { useTopDiary } from "../../features/top/hooks/useTopDiary.js";
import { TOP_KINDS, topApiPath } from "../../features/top/topKinds.js";
import { topEntries, topProgress } from "../../lib/topList.js";

function KindProgress({ kind, session }) {
  const { mediaType, noun } = TOP_KINDS[kind];
  const { data } = useContent(topApiPath(kind));
  const titles = data?.results ?? [];
  const { diary, isReady } = useTopDiary(mediaType, titles, session);
  if (!isReady) return null;
  const { seen } = topProgress(topEntries(titles, diary));

  return (
    <Link to={`/top/${kind}`} className="group block flex-1 py-1">
      <span className="text-sm text-text-muted">
        <span className="mr-1.5 text-2xl font-extrabold tabular-nums text-white">{seen}</span>
        of {titles.length}{" "}
        <span className="underline-offset-4 group-hover:text-white group-hover:underline">{noun} seen</span>
      </span>
      <span className="mt-1.5 block h-2 bg-surface-3">
        <span className="block h-full bg-ink" style={{ width: `${seen}%` }} />
      </span>
    </Link>
  );
}

// How far into the two Top 100 lists. Your own profile only: the watch diary is
// private, so for anyone else the count would be wrong.
export default function ProfileTopProgress({ session }) {
  return (
    // Hidden until a count is in, so a list that fails leaves no bare heading.
    <section className="hidden has-[a]:block">
      <ProfileSectionHeading>Top 100</ProfileSectionHeading>
      <div className="flex flex-col gap-4 sm:flex-row sm:gap-10">
        {Object.keys(TOP_KINDS).map((kind) => (
          <KindProgress key={kind} kind={kind} session={session} />
        ))}
      </div>
    </section>
  );
}
