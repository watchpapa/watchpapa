import SettingsSection from "../../../components/settings/SettingsSection.jsx";
import SettingsRow from "../../../components/settings/SettingsRow.jsx";
import ExportButton from "../../../components/settings/ExportButton.jsx";
import Button from "../../../components/ui/Button.jsx";
import { ImportIcon } from "../../../components/icons/index.jsx";

function DataSection({ session }) {
  return (
    <SettingsSection id="data" title="Your data">
      <SettingsRow label="Import" hint="From a Letterboxd export or a watchpapa CSV.">
        <Button to="/import" variant="secondary" size="md" icon={ImportIcon}>Import data</Button>
      </SettingsRow>
      <SettingsRow label="Export" hint="Everything you added: ratings, diary, watchlists, follows and your account.">
        <ExportButton session={session} />
      </SettingsRow>
    </SettingsSection>
  );
}

export default DataSection;
