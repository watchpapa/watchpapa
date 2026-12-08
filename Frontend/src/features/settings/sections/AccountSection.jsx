import SettingsSection from "../../../components/settings/SettingsSection.jsx";
import SettingsRow from "../../../components/settings/SettingsRow.jsx";
import Button from "../../../components/ui/Button.jsx";

function AccountSection() {
  return (
    <SettingsSection id="account" title="Account" danger>
      <SettingsRow label="Delete account" hint="See what goes, take a copy, then confirm by signing in again.">
        <Button to="/settings/delete-account" variant="danger" size="md">Delete my account</Button>
      </SettingsRow>
    </SettingsSection>
  );
}

export default AccountSection;
