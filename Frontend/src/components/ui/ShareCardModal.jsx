import { useEffect, useState } from "react";
import { canShareImages, downloadImage, shareImage } from "../../lib/shareImage.js";
import { cn } from "../../lib/cn.js";
import Modal from "./Modal.jsx";
import Button from "./Button.jsx";
import PillTabs from "./PillTabs.jsx";
import { ShareIcon, DownloadIcon } from "../icons/index.jsx";

const FORMAT_TABS = [
  { value: "story", label: "Story" },
  { value: "square", label: "Square" },
];

// The preview on screen, from md as tall as the window allows or narrower when
// that would push out the controls.
const PREVIEW_SIZES = {
  story: "aspect-[9/16] h-[max(16rem,min(calc(100svh-24rem),35rem))] md:h-[min(calc(94svh-6rem),calc((100svw-25rem)*16/9))]",
  square: "aspect-square w-full md:h-[min(calc(94svh-6rem),calc(100svw-25rem))] md:w-auto",
};

// Twice the card's size: three times would pass the largest canvas phones draw.
const DOWNLOAD_SCALE = 2;

// A share card with its preview, shape choice and buttons. `draw(formatName,
// scale)` makes the picture; keep it stable, a new one redraws the preview.
export default function ShareCardModal({ onClose, title, previewAlt, fileName, shareTitle, draw }) {
  const [formatName, setFormatName] = useState("story");
  const [preview, setPreview] = useState(null); // { formatName, url } once drawn
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let url = null;
    draw(formatName)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPreview({ formatName, url });
      })
      .catch(() => {
        if (!cancelled) setPreview({ formatName, url: null });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [draw, formatName]);

  // Both buttons: draw the full-size card, then hand it over.
  async function handOver(deliver, failureMessage) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deliver(await draw(formatName, DOWNLOAD_SCALE));
    } catch {
      setError(failureMessage);
    } finally {
      setBusy(false);
    }
  }

  const handleDownload = () => handOver((blob) => downloadImage(blob, fileName), "Download failed. Try again.");
  const handleShare = () => handOver((blob) => shareImage(blob, fileName, shareTitle), "Share failed. Try downloading instead.");

  const shown = preview?.formatName === formatName ? preview : null;

  return (
    <Modal open onClose={onClose} title={title} size="md" panelClassName="sm:max-h-[94svh] md:w-fit md:max-w-full">
      <div className="flex flex-col gap-4 md:flex-row md:gap-5">
        <div className={cn("mx-auto shrink-0 overflow-hidden rounded-md border border-border-strong bg-surface-2 md:mx-0", PREVIEW_SIZES[formatName])}>
          {shown?.url ? (
            <img src={shown.url} alt={previewAlt} className="h-full w-full" />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-text-faint">
              {shown ? "Preview unavailable" : "Drawing preview…"}
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4 md:w-72">
          <PillTabs aria-label="Card shape" tabs={FORMAT_TABS} value={formatName} onChange={setFormatName} fill />

          {error && <p className="text-sm text-red-400">{error}</p>}

          <div className="flex flex-col gap-2">
            <Button variant="primary" full icon={DownloadIcon} loading={busy} onClick={handleDownload}>
              Download
            </Button>
            {canShareImages() && (
              <Button variant="secondary" full icon={ShareIcon} loading={busy} onClick={handleShare}>
                Share
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
