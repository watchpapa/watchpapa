import { Link } from "react-router-dom";
import { HeartDisplay } from "../rating/HeartDisplay.jsx";
import { LockIcon } from "../icons/index.jsx";

const PREMIUM_TIERS = new Set(["premium", "pro", "pro_plus", "god"]);
const PRO_TIERS = new Set(["pro", "pro_plus", "god"]);

// Seeded pseudo-random for inaccurate blur data (consistent per profile).
function seededRandom(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

function hashStr(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function fakeGenres(profileId) {
  const rand = seededRandom(hashStr(profileId + "g"));
  const names = ["Drama", "Thriller", "Comedy", "Action", "Sci-Fi", "Horror", "Romance", "Animation"];
  return names.slice(0, 5).map((name) => ({
    genre_name: name,
    rating_count: Math.floor(rand() * 60 + 10),
    avg_value: (rand() * 4 + 5).toFixed(1),
  }));
}

function fakeDecades(profileId) {
  const rand = seededRandom(hashStr(profileId + "d"));
  return [1980, 1990, 2000, 2010, 2020].map((decade) => ({
    decade,
    count: Math.floor(rand() * 50 + 5),
  }));
}

function fakeMonthly(profileId) {
  const rand = seededRandom(hashStr(profileId + "m"));
  return Array.from({ length: 12 }, (_, i) => ({
    month: `2024-${String(i + 1).padStart(2, "0")}`,
    count: Math.floor(rand() * 15 + 1),
  }));
}

const BAR = "absolute bottom-0 w-full rounded-t-sm bg-brand/40 transition-colors group-hover:bg-brand";

function LockedOverlay({ requiredTier, isOwn, username }) {
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-xl bg-surface/80 backdrop-blur-[2px]">
      <LockIcon size={20} className="text-text-muted" />
      <p className="text-xs font-semibold text-text-muted">
        {requiredTier === "premium" ? "Premium" : "Pro"} feature
      </p>
      {isOwn ? (
        <Link
          to="/subscription"
          className="rounded-lg border border-border-strong px-3 py-1 text-xs font-semibold text-brand-light transition hover:border-border-hover hover:text-text-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light"
        >
          Upgrade
        </Link>
      ) : (
        <p className="text-[11px] text-text-muted">
          {username ? `@${username} hasn't unlocked this` : "Not unlocked"}
        </p>
      )}
    </div>
  );
}

function BarTip({ children }) {
  return (
    <div className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border-strong bg-surface-4 px-2.5 py-1.5 text-xs text-text-strong opacity-0 transition-opacity duration-100 group-hover:opacity-100">
      {children}
    </div>
  );
}

// One block of the stats area: a title in plain text, the content, and the lock when the owner's tier
// does not unlock it. Every block shares this recipe, so the area reads as one object.
function StatPanel({ title, locked, requiredTier, isOwn, username, className, children }) {
  return (
    <section className={`relative rounded-xl border border-border/50 bg-surface p-4 ${locked ? "overflow-hidden" : ""} ${className ?? ""}`}>
      {locked && <LockedOverlay requiredTier={requiredTier} isOwn={isOwn} username={username} />}
      <h3 className="mb-3 text-sm font-semibold text-accent">{title}</h3>
      <div className={locked ? "select-none" : ""}>{children}</div>
    </section>
  );
}

function pct(count, total) {
  return total > 0 ? Math.round((count / total) * 100) : 0;
}

function fmtMonth(ym) {
  const [y, m] = ym.split("-");
  return `${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][parseInt(m,10)-1]} ${y}`;
}

function OwnHistogram({ histogram, total, avg }) {
  if (!total) return <p className="text-xs text-text-muted">No ratings yet</p>;
  const maxCount = Math.max(...Object.values(histogram), 1);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <HeartDisplay value={Math.round(avg)} size="sm" />
        <span className="text-sm font-semibold text-brand-light">{avg}/10 avg</span>
        <span className="text-xs text-text-muted">{total} ratings</span>
      </div>
      <div className="flex items-end gap-[3px]" style={{ height: 32 }}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => {
          const count = histogram[v] ?? 0;
          const h = maxCount > 0 ? (count / maxCount) * 100 : 0;
          return (
            <div key={v} className="group relative flex-1" style={{ height: "100%" }}>
              <div className={BAR} style={{ height: `${Math.max(h, count > 0 ? 10 : 2)}%` }} />
              {count > 0 && (
                <BarTip>{v}/10: {count} rating{count !== 1 ? "s" : ""} ({pct(count, total)}%)</BarTip>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ownerTier drives which stats are unlocked.
// profileId is the profile being viewed (not the viewer).
// Stats are fetched by the parent (ProfilePage) and passed as props.
export function ProfileStats({ profileId, basic, genreStats, decadeStats, monthlyStats, ownerTier, isOwn, username }) {
  const canSeeGenre = PREMIUM_TIERS.has(ownerTier);
  const canSeePro = PRO_TIERS.has(ownerTier);

  if (!basic) return null;

  const fakeGen = canSeeGenre ? null : fakeGenres(profileId);
  const fakeDec = canSeePro ? null : fakeDecades(profileId);
  const fakeMon = canSeePro ? null : fakeMonthly(profileId);
  const who = isOwn ? "Your" : `@${username}`;
  const genres = (canSeeGenre ? genreStats ?? [] : fakeGen).slice(0, 5);
  const decades = canSeePro ? decadeStats ?? [] : fakeDec;
  const months = canSeePro ? monthlyStats ?? [] : fakeMon;
  const maxDecade = Math.max(...decades.map((x) => x.count), 1);
  const maxMonth = Math.max(...months.map((x) => x.count), 1);

  return (
    <div className="space-y-4">
      {/* Always visible: the totals and the histogram */}
      <StatPanel title={`${who} stats`}>
        <div className="mb-4 grid grid-cols-2 gap-y-4 sm:grid-cols-4 sm:divide-x sm:divide-border/40">
          {[
            ["Total ratings", basic.total],
            ["Movies", basic.movieCount],
            ["Shows", basic.showCount],
            ["Episodes", basic.episodeCount + basic.seasonCount],
          ].map(([label, val]) => (
            <div key={label} className="sm:px-4 sm:first:pl-0">
              <p className="text-2xl font-extrabold tabular-nums text-text-strong">{val}</p>
              <p className="text-xs text-text-muted">{label}</p>
            </div>
          ))}
        </div>
        {basic.total > 0 && (
          <OwnHistogram histogram={basic.histogram} total={basic.total} avg={basic.avg} />
        )}
      </StatPanel>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Genre breakdown: Premium and up */}
        <StatPanel title={`${who} top genres`} locked={!canSeeGenre} requiredTier="premium" isOwn={isOwn} username={username}>
          <div className="space-y-2">
            {genres.map((g, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-20 shrink-0 truncate text-xs text-text-link">{g.genre_name}</span>
                <div className="relative h-2 flex-1 rounded-full bg-surface-3">
                  <div
                    className="absolute left-0 top-0 h-full rounded-full bg-brand/60"
                    style={{ width: `${Math.min(100, (g.rating_count / ((canSeeGenre ? genreStats?.[0] : fakeGen[0])?.rating_count ?? 1)) * 100)}%` }}
                  />
                </div>
                <span className="w-10 text-right text-xs tabular-nums text-text-muted">{g.rating_count}</span>
              </div>
            ))}
          </div>
        </StatPanel>

        {/* Decade breakdown: Pro and up */}
        <StatPanel title={`${who} top decades`} locked={!canSeePro} requiredTier="pro" isOwn={isOwn} username={username}>
          <div className="flex items-end gap-2" style={{ height: 40 }}>
            {decades.map((d) => (
              <div key={d.decade} className="group relative flex-1" style={{ height: "100%" }}>
                <div className={BAR} style={{ height: `${Math.max((d.count / maxDecade) * 100, 8)}%` }} />
                <BarTip>{d.decade}s: {d.count} rating{d.count !== 1 ? "s" : ""}</BarTip>
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex gap-2">
            {decades.map((d) => (
              <span key={d.decade} className="flex-1 text-center text-[10px] text-text-muted">{d.decade}s</span>
            ))}
          </div>
        </StatPanel>

        {/* Monthly activity: Pro and up */}
        <StatPanel title={`${who} activity`} locked={!canSeePro} requiredTier="pro" isOwn={isOwn} username={username}>
          <div className="flex items-end gap-[3px]" style={{ height: 40 }}>
            {months.map((m) => (
              <div key={m.month} className="group relative flex-1" style={{ height: "100%" }}>
                <div className={BAR} style={{ height: `${Math.max((m.count / maxMonth) * 100, 5)}%` }} />
                <BarTip>{fmtMonth(m.month)}: {m.count} rating{m.count !== 1 ? "s" : ""}</BarTip>
              </div>
            ))}
          </div>
        </StatPanel>
      </div>
    </div>
  );
}
