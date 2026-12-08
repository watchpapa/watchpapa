import Button from "../ui/Button.jsx";
import { DownloadIcon } from "../icons/index.jsx";
import { useDataExport } from "../../features/settings/hooks/useDataExport.js";

function ExportButton({ session }) {
  const { download, isExporting, error } = useDataExport(session);
  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <Button variant="secondary" size="md" icon={DownloadIcon} onClick={download} loading={isExporting}>
        {isExporting ? "Preparing…" : "Download CSV"}
      </Button>
      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
}

export default ExportButton;
