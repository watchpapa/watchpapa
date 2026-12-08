import { useState } from "react";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Button from "../../components/ui/Button.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import SettingsSection from "../../components/settings/SettingsSection.jsx";
import { useEditProfile } from "../../features/profile/hooks/useEditProfile.js";
import { useCurrentUser } from "../../features/profile/CurrentUserContext.jsx";
import { FavouritesEditor } from "../../components/profile/FavouritesEditor.jsx";
import AvatarPicker from "../../components/profile/AvatarPicker.jsx";
import BannerPicker from "../../components/profile/BannerPicker.jsx";
import { ArrowLeftIcon } from "../../components/icons/index.jsx";

function EditProfilePage({ session }) {
  const { bio, saveBio, favourites, setFavourite, banner, bannerSaving, saveBanner, avatar, avatarSaving, setAvatarPoster, uploadAvatarPhoto, setAvatarDefault, saving, error, loaded } = useEditProfile(session);
  const me = useCurrentUser();
  const [localBio, setLocalBio] = useState(null); // null = not edited yet → mirrors saved bio
  const [bioSaved, setBioSaved] = useState(false);
  const draft = localBio ?? bio ?? "";

  const username = me.username || session?.user?.user_metadata?.username || "";

  const handleSaveBio = async () => {
    await saveBio(draft);
    setLocalBio(null);
    setBioSaved(true);
    setTimeout(() => setBioSaved(false), 2000);
  };

  return (
    <AppLayout session={session}>
      <PageHead title="Edit profile — watchpapa" path="/profile/edit" noindex />
      <PageContainer width="standard" className="space-y-10">
        <PageHeader title="Edit profile" size="lg" ruled actions={<Button to={`/u/${username}`} variant="outline" size="sm" icon={ArrowLeftIcon}>Back to profile</Button>} />

        {error && <ErrorNote inline>{error}</ErrorNote>}

        {!loaded ? (
          <>
            <Skeleton className="h-72" />
            <Skeleton className="h-56" />
            <Skeleton className="h-64" />
          </>
        ) : (
          <>
            {/* In the order they appear on the profile itself */}
            <SettingsSection id="banner" title="Profile banner" description="Pick which favourite's artwork sits behind your profile header, and crop it." className="border-t-0 pt-0">
              <div className="py-3">
                <BannerPicker favourites={favourites} banner={banner} saving={bannerSaving} onSave={saveBanner} />
              </div>
            </SettingsSection>

            <div className="grid gap-10 lg:grid-cols-2">
              <SettingsSection id="avatar" title="Avatar" description="Shown next to your name everywhere in the app.">
                <div className="py-3">
                  <AvatarPicker username={username} tier={me.tier} avatar={avatar} avatarSaving={avatarSaving} setAvatarPoster={setAvatarPoster} uploadAvatarPhoto={uploadAvatarPhoto} setAvatarDefault={setAvatarDefault} />
                </div>
              </SettingsSection>

              <SettingsSection id="bio" title="Bio" description="A line or two under your name." className="flex flex-col [&>div]:flex [&>div]:flex-1 [&>div]:flex-col">
                <div className="flex flex-1 flex-col gap-3 py-3">
                  <textarea
                    value={draft}
                    onChange={(e) => { setLocalBio(e.target.value); setBioSaved(false); }}
                    maxLength={200}
                    aria-label="Bio"
                    placeholder="Tell people a bit about yourself…"
                    className="min-h-28 w-full flex-1 resize-none rounded-md border border-field bg-surface-3 px-4 py-3 text-sm text-white placeholder:text-text-faint outline-none transition focus:border-brand-light focus:ring-1 focus:ring-brand"
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-text-faint">{draft.length}/200</span>
                    <Button size="sm" onClick={handleSaveBio} loading={saving} disabled={draft === (bio ?? "")}>
                      {bioSaved ? "Saved!" : "Save bio"}
                    </Button>
                  </div>
                </div>
              </SettingsSection>
            </div>

            <SettingsSection id="favourites" title="Favourites" description="Five movies or shows, shown on your profile and share cards. Choose a slot to change it.">
              <div className="py-3">
                <FavouritesEditor favourites={favourites} setFavourite={setFavourite} />
              </div>
            </SettingsSection>
          </>
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default EditProfilePage;
