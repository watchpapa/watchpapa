import { Navigate } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Button from "../../components/ui/Button.jsx";
import SettingsSection from "../../components/settings/SettingsSection.jsx";
import ExportButton from "../../components/settings/ExportButton.jsx";
import ConfirmDeletion from "../../components/account/ConfirmDeletion.jsx";
import OtherAccountNote from "../../components/account/OtherAccountNote.jsx";
import { useAccountContents } from "../../features/settings/hooks/useAccountContents.js";
import { supabase } from "../../lib/supabase.js";
import { isOtherAccount, rememberDeletion, wasJustDeleted } from "../../lib/accountDeletion.js";

const UNKNOWN = "—";

function Contents({ userId }) {
  const contents = useAccountContents(userId);
  return (
    <SettingsSection id="goes" title="What goes">
      <dl className="divide-y divide-border">
        {contents.map(({ label, count }) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-sm text-text">{label}</dt>
            <dd className="text-lg font-extrabold tabular-nums text-white">{count?.toLocaleString("en-US") ?? UNKNOWN}</dd>
          </div>
        ))}
      </dl>
      <p className="py-3 text-sm text-text-dim">Also your profile, favourites, photo, plan and rewards.</p>
    </SettingsSection>
  );
}

function Consequences() {
  return (
    <SettingsSection id="happens" title="What happens">
      <ul className="divide-y divide-border text-sm text-text">
        <li className="py-2.5">Your account closes at once and you are signed out.</li>
        <li className="py-2.5">Everything in it is erased within 30 days. Encrypted backups expire up to 30 days after that.</li>
        <li className="py-2.5">Nobody can bring it back. You can sign up again with the same email, starting empty.</li>
      </ul>
    </SettingsSection>
  );
}

function Goodbye() {
  return (
    <>
      <PageHeader size="lg" ruled title="Your account is deleted" />
      <p className="max-w-prose text-sm text-text">
        You have been signed out. Your data is erased within 30 days, and encrypted backups expire up to 30 days after that.
      </p>
      <Button to="/" variant="secondary" className="mt-5">Back to watchpapa</Button>
    </>
  );
}

function Frame({ session, breadcrumbs, children }) {
  return (
    <AppLayout session={session} breadcrumbs={breadcrumbs}>
      <PageHead title="Delete account" path="/settings/delete-account" noindex />
      <PageContainer width="reading">{children}</PageContainer>
    </AppLayout>
  );
}

const BREADCRUMBS = [
  { label: "Settings", to: "/settings" },
  { label: "Delete account", to: "/settings/delete-account" },
];

async function finishDeletion() {
  rememberDeletion(window.sessionStorage);
  await supabase.auth.signOut();
}

// Deleting an account, on a page of its own: what goes, a copy to take, then a fresh
// sign-in. The route has no guard: signed out it shows the goodbye, and an account that
// a provider has only just created must not be sent off to pick a username first.
function DeleteAccountPage({ session }) {
  if (!session) {
    if (!wasJustDeleted(window.sessionStorage)) return <Navigate to="/login" replace />;
    return <Frame session={session}><Goodbye /></Frame>;
  }

  // Said at the top and instead of the page: its numbers would be the wrong account's.
  if (isOtherAccount(window.sessionStorage, session.user.id)) {
    return (
      <Frame session={session} breadcrumbs={BREADCRUMBS}>
        <PageHeader size="lg" ruled title="That was a different account" />
        <OtherAccountNote email={session.user.email} />
      </Frame>
    );
  }

  return (
    <Frame session={session} breadcrumbs={BREADCRUMBS}>
      <PageHeader size="lg" ruled title="Delete your account" subtitle="Fewer emails or a private profile do not need this: both are in Settings." />
      {/* The title already sits on a rule, so the first section needs none. */}
      <div className="space-y-10 [&>section:first-child]:border-t-0 [&>section:first-child]:pt-0">
        <Contents userId={session.user.id} />
        <Consequences />
        <SettingsSection id="copy" title="Take a copy first">
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <p className="text-sm text-text-dim">One CSV file with everything you added. After deleting, there is nothing left to download.</p>
            <ExportButton session={session} />
          </div>
        </SettingsSection>
        <SettingsSection id="confirm" title="Confirm it is you" danger>
          <ConfirmDeletion user={session.user} onDeleted={finishDeletion} />
        </SettingsSection>
      </div>
    </Frame>
  );
}

export default DeleteAccountPage;
