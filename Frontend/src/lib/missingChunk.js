// Pages other than Home are separate files, fetched when first opened. A deploy
// replaces them, so a tab opened before it asks for names that are gone; reloading
// brings the current ones.

const KEY = "wp_reloaded_for_chunk";
// A file that is still missing right after a reload would loop.
const MIN_GAP_MS = 60_000;

export function reloadOnMissingChunk({ target, storage, reload, now }) {
  target.addEventListener("vite:preloadError", (event) => {
    const last = Number(storage.getItem(KEY));
    if (last && now() - last < MIN_GAP_MS) return;
    storage.setItem(KEY, String(now()));
    event.preventDefault();
    reload();
  });
}
