import { useState } from "react";
import { useConfirm } from "../../hooks/useConfirm.jsx";
import { Link, useParams } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import Avatar from "../../components/ui/Avatar.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import { useProfileData } from "../../features/profile/hooks/useProfileData.js";
import { useProfileActivity } from "../../features/profile/hooks/useProfileActivity.js";
import { useProfileStats } from "../../features/profile/hooks/useProfileStats.js";
import { useObserve } from "../../features/observe/hooks/useObserve.js";
import { useObserveCounts } from "../../features/observe/hooks/useObserveCounts.js";
import { useProfileStreak } from "../../features/profile/hooks/useProfileStreak.js";
import { ProfileFavourites } from "../../components/profile/ProfileFavourites.jsx";
import { ProfileStats } from "../../components/profile/ProfileStats.jsx";
import ProfileTopProgress from "../../components/profile/ProfileTopProgress.jsx";
import { ACTIVITY_GRID } from "../../components/profile/ProfileActivityRow.jsx";
import { ProfileActivity } from "../../components/profile/ProfileActivity.jsx";
import ProfileShareModal from "../../components/profile/ProfileShareModal.jsx";
import { tierLabel } from "../../lib/tierMeta.js";
import ProfileBanner from "../../components/profile/ProfileBanner.jsx";
import { StreakStat } from "../../components/profile/StreakStat.jsx";
import { CheckIcon, EditIcon, LockIcon, SettingsIcon, ShareIcon, UserIcon } from "../../components/icons/index.jsx";

// One figure of the strip under the name.
function CountLink({ to, value, label }) {
  return (
    <Link to={to} className="group py-3 leading-tight">
      <span className="block text-2xl font-extrabold tabular-nums text-white">{value}</span>
      <span className="text-xs text-text-muted underline-offset-4 group-hover:text-white group-hover:underline">{label}</span>
    </Link>
  );
}

// Observe + block controls shown on another user's profile.
function ObserveControls({ targetId, targetIsPrivate, session, onChange }) {
  const [ask, dialog] = useConfirm();
  const { status, isBlocked, loading, busy, observe, unobserve, block, unblock } = useObserve(targetId, session);

  if (loading) return <Skeleton className="h-9 w-28" />;
  const afterChange = () => onChange?.();

  if (isBlocked) {
    return <Button variant="secondary" size="sm" onClick={async () => { await unblock(); afterChange(); }} loading={busy}>Unblock</Button>;
  }

  const handleObserve = async () => {
    if (status === "accepted" || status === "pending") await unobserve();
    else await observe();
    afterChange();
  };
  const handleBlock = async () => {
    if (!(await ask({ title: "Block this user?", message: "Any observe relationship between you will be removed.", confirmLabel: "Block" }))) return;
    await block();
    afterChange();
  };

  return (
    <>
      {status === "accepted" ? (
        <Button variant="success" size="sm" onClick={handleObserve} loading={busy} title="Unobserve" icon={CheckIcon}>Observing</Button>
      ) : status === "pending" ? (
        <Button variant="secondary" size="sm" onClick={handleObserve} loading={busy} title="Cancel request">Requested</Button>
      ) : (
        <Button size="sm" onClick={handleObserve} loading={busy}>{targetIsPrivate ? "Request to observe" : "Observe"}</Button>
      )}
      <Button variant="outline" size="sm" onClick={handleBlock} disabled={busy}>Block</Button>
      {dialog}
    </>
  );
}

function ProfilePage({ session }) {
  const { username } = useParams();
  const { profile, tier, favourites, isOwn, canViewRatings, loading, notFound } = useProfileData(username, session);
  // The watch diary is private to its owner, so only your own profile asks for it.
  const activity = useProfileActivity({ ratingsOf: canViewRatings ? profile?.id : null, watchesOf: isOwn ? profile?.id : null });
  const { basic, genreStats, decadeStats, monthlyStats } = useProfileStats(canViewRatings ? profile?.id : null, tier);
  const { counts, reload: reloadCounts } = useObserveCounts(profile?.id);
  const { streak } = useProfileStreak(profile?.id, session);
  const [shareOpen, setShareOpen] = useState(false);

  if (loading) {
    return (
      <AppLayout session={session}>
        <PageContainer width="standard" className="space-y-8" aria-busy="true">
          <div>
            <Skeleton className="h-32 sm:h-44 lg:h-52" />
            <div className="-mt-12 flex items-end gap-4 px-3 sm:-mt-16">
              <Skeleton className="relative h-24 w-24 shrink-0 rounded-full border-4 border-bg sm:h-32 sm:w-32" />
              <div className="min-w-0 flex-1 space-y-2 pb-1">
                <Skeleton className="h-8 w-48 sm:h-10" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
            <Skeleton className="mt-6 h-16" />
          </div>
          <div className={ACTIVITY_GRID}>
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="my-3 h-[84px]" />)}
          </div>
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

  const canShare = isOwn || profile?.setting_allow_profile_share;
  const memberSince = new Date(profile.created_at).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <AppLayout session={session}>
      <PageHead title={`${profile.username} — watchpapa`} description={profile.bio ?? `${profile.username}'s profile on watchpapa.`} path={`/u/${profile.username}`} noindex />

      <PageContainer width="standard" className="space-y-8">
        <header>
          <ProfileBanner
            favourites={favourites}
            position={profile.banner_favourite_position}
            crop={profile.banner_crop}
            className="h-32 rounded-sm sm:h-44 lg:h-60"
          />

          {/* relative z-10: the banner above is positioned, so without this the
              overlapping avatar + name would paint underneath it. */}
          <div className="relative z-10 -mt-12 flex flex-col gap-4 sm:-mt-16 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-end gap-4 pl-3">
              <Avatar
                username={profile.username}
                avatarType={profile.avatar_type}
                avatarPosterPath={profile.avatar_poster_path}
                avatarUploadPath={profile.avatar_upload_path}
                size="xl"
                className="border-bg sm:h-32 sm:w-32 sm:text-5xl"
              />
              <div className="min-w-0 pb-1">
                <h1 className="truncate text-3xl font-black tracking-tight text-white sm:text-5xl">{profile.username}</h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Badge size="sm">{tierLabel(tier)}</Badge>
                  {profile.is_private && <Badge size="sm"><LockIcon size={11} /> Private</Badge>}
                  <span className="text-xs text-text-muted">Member since {memberSince}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 sm:justify-end">
              {canShare && <Button variant="outline" size="sm" icon={ShareIcon} onClick={() => setShareOpen(true)}>Share</Button>}
              {isOwn ? (
                <>
                  <Button to="/profile/edit" variant="outline" size="sm" icon={EditIcon}>Edit profile</Button>
                  <Button to="/settings" variant="outline" size="sm" icon={SettingsIcon} aria-label="Settings">Settings</Button>
                </>
              ) : (
                <ObserveControls targetId={profile.id} targetIsPrivate={profile.is_private} session={session} onChange={reloadCounts} />
              )}
            </div>
          </div>

          {profile.bio && <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-text">{profile.bio}</p>}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-10 border-y border-border">
            <div className="flex flex-wrap gap-x-10">
              <CountLink to={`/u/${profile.username}/observers`} value={counts.observers} label="Observers" />
              <CountLink to={`/u/${profile.username}/observing`} value={counts.observing} label="Observing" />
              {canViewRatings && basic?.total != null && <CountLink to={`/u/${profile.username}/ratings`} value={basic.total} label="Ratings" />}
            </div>
            {streak && <StreakStat streak={streak} />}
          </div>
        </header>

        {favourites.length > 0 && <ProfileFavourites favourites={favourites} isOwn={isOwn} username={profile.username} />}

        {isOwn && <ProfileTopProgress session={session} />}

        {!canViewRatings ? (
          <EmptyState icon={LockIcon} title="This account is private" description={`Observe @${profile.username} to see their ratings and stats once your request is accepted.`} />
        ) : (
          <>
            <ProfileActivity activity={activity} isOwn={isOwn} username={profile.username} />
            <ProfileStats profileId={profile.id} basic={basic} genreStats={genreStats} decadeStats={decadeStats} monthlyStats={monthlyStats} watches={activity.watchStats} ownerTier={tier} isOwn={isOwn} username={profile.username} />
          </>
        )}
      </PageContainer>

      {shareOpen && canShare && (
        <ProfileShareModal onClose={() => setShareOpen(false)} profile={profile} favourites={favourites} basic={basic} genreStats={genreStats} decadeStats={decadeStats} />
      )}
    </AppLayout>
  );
}

export default ProfilePage;
