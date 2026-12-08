import { useState } from "react";
import { apiFetch } from "../../../lib/api.js";
import { buildExportCsv, titlesToLookUp } from "../../../lib/dataExport.js";

const TITLES_PER_REQUEST = 18; // keep in step with the worker BATCH_MAX var

async function lookUpTitles(titles, session) {
  const cards = {};
  for (let i = 0; i < titles.length; i += TITLES_PER_REQUEST) {
    const body = JSON.stringify({ items: titles.slice(i, i + TITLES_PER_REQUEST) });
    const found = await apiFetch("/api/content/batch", { session, method: "POST", body });
    Object.assign(cards, found.cards);
  }
  return cards;
}

function saveFile(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

// Downloads everything the account holds as a watchpapa CSV.
export function useDataExport(session) {
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState(null);

  const download = async () => {
    setIsExporting(true);
    setError(null);
    try {
      const { rows } = await apiFetch("/api/import/export", { session });
      const cards = await lookUpTitles(titlesToLookUp(rows), session);
      const today = new Date().toISOString().slice(0, 10);
      saveFile(`watchpapa-export-${today}.csv`, buildExportCsv(rows, cards));
    } catch (failure) {
      setError(failure?.message ?? "Export failed. Please try again.");
    }
    setIsExporting(false);
  };

  return { download, isExporting, error };
}
