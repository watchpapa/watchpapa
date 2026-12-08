import { useState } from "react";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import SectionNav from "../../components/ui/SectionNav.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import { usePreferences } from "../../features/preferences/PreferencesContext.jsx";
import { useCurrentUser } from "../../features/profile/CurrentUserContext.jsx";
import { useSettingsData } from "../../features/settings/hooks/useSettingsData.js";
import ProfileSection from "../../features/settings/sections/ProfileSection.jsx";
import PreferencesSection from "../../features/settings/sections/PreferencesSection.jsx";
import ContentRegionSection from "../../features/settings/sections/ContentRegionSection.jsx";
import StreamingSection from "../../features/settings/sections/StreamingSection.jsx";
import HomeRowsSection from "../../features/settings/sections/HomeRowsSection.jsx";
import NotificationsSection from "../../features/settings/sections/NotificationsSection.jsx";
import PrivacySection from "../../features/settings/sections/PrivacySection.jsx";
import PlanSection from "../../features/settings/sections/PlanSection.jsx";
import DataSection from "../../features/settings/sections/DataSection.jsx";
import AccountSection from "../../features/settings/sections/AccountSection.jsx";

const SECTIONS = [
  { id: "profile", label: "Profile" },
  { id: "preferences", label: "Preferences" },
  { id: "content", label: "Content & region" },
  { id: "streaming", label: "Streaming" },
  { id: "home", label: "Home page" },
  { id: "notifications", label: "Notifications" },
  { id: "privacy", label: "Privacy" },
  { id: "plan", label: "Plan & rewards" },
  { id: "data", label: "Your data" },
  { id: "account", label: "Account", danger: true },
];

// Settings: a section nav (tabs on phones, a sticky side list on desktop) and
// the sections, each on its own rule. Each section owns its own state and writes.
function SettingsPage({ session }) {
  const { uid, profile, setProfile, blocked, setBlocked, expiresAt, loading, reload } = useSettingsData(session);
  const me = useCurrentUser();
  const prefs = usePreferences();
  const [prefsBusy, setPrefsBusy] = useState(false);
  const updatePref = async (partial) => {
    setPrefsBusy(true);
    await prefs.update(partial);
    setPrefsBusy(false);
  };

  return (
    <AppLayout session={session}>
      <PageHead title="Settings" path="/settings" noindex />
      <PageContainer width="standard">
        <PageHeader title="Settings" subtitle="Your profile, content preferences, privacy and plan." size="lg" ruled />
        <div className="flex flex-col gap-6 lg:flex-row lg:gap-10">
          <div className="lg:w-48 lg:shrink-0">
            <SectionNav label="Settings sections" sections={SECTIONS} />
          </div>
          {/* The title already sits on a rule, so the first section needs none. */}
          <div className="min-w-0 flex-1 space-y-10 [&>section:first-child]:border-t-0 [&>section:first-child]:pt-0">
            {loading ? (
              <>
                {[40, 56, 40, 48, 56, 40, 64, 32, 40].map((h, i) => <Skeleton key={i} style={{ height: `${h * 4}px` }} />)}
              </>
            ) : (
              <>
                <ProfileSection session={session} uid={uid} profile={profile} setProfile={setProfile} />
                <PreferencesSection uid={uid} profile={profile} setProfile={setProfile} prefs={prefs} updatePref={updatePref} prefsBusy={prefsBusy} tier={me.tier} />
                <ContentRegionSection prefs={prefs} updatePref={updatePref} prefsBusy={prefsBusy} />
                <StreamingSection prefs={prefs} updatePref={updatePref} prefsBusy={prefsBusy} tier={me.tier} />
                <HomeRowsSection prefs={prefs} updatePref={updatePref} prefsBusy={prefsBusy} />
                <NotificationsSection uid={uid} />
                <PrivacySection uid={uid} profile={profile} setProfile={setProfile} blocked={blocked} setBlocked={setBlocked} />
                <PlanSection profile={profile} tier={me.tier} isEarlyAdopter={me.isEarlyAdopter} expiresAt={expiresAt} onClaimed={() => { reload(); me.refresh(); }} />
                <DataSection session={session} />
                <AccountSection />
              </>
            )}
          </div>
        </div>
      </PageContainer>
    </AppLayout>
  );
}

export default SettingsPage;
