import { useEffect, useState } from "react";
import { useRating } from "../../features/rating/hooks/useRating.js";
import { generateMediaShareCard } from "./generateMediaShareCard.js";
import Modal from "../ui/Modal.jsx";
import Button from "../ui/Button.jsx";
import { ShareIcon, DownloadIcon } from "../icons/index.jsx";

// The dialog around the story-format share card: preview at 1x, downloaded or
// shared at 3x. generateMediaShareCard.js draws the picture.
export function MediaShareModal({ mediaType, mediaData, session, onClose }) {
  const [caption, setCaption] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const { value: userRating } = useRating(mediaType, mediaData.entityId, session);
  const mergedData = { ...mediaData, mediaType, userRating, username: session?.user?.user_metadata?.username || "user" };

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const blob = await generateMediaShareCard(mergedData, 1, caption);
        if (cancelled) return;
        setPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
      } catch (err) {
        console.error("Failed to generate preview:", err);
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caption, mergedData.userRating]);

  useEffect(() => () => { setPreview((prev) => { if (prev) URL.revokeObjectURL(prev); return null; }); }, []);

  async function getHiResBlob() {
    return generateMediaShareCard(mergedData, 3, caption);
  }

  async function handleDownload() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await getHiResBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${mediaData.title.replace(/[^a-z0-9]/gi, "-").toLowerCase()}-watchpapa.png`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Download failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleShare() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await getHiResBlob();
      const file = new File([blob], "watchpapa-share.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Check out this ${mediaType} on watchpapa` });
      } else {
        await handleDownload();
      }
    } catch (err) {
      if (err?.name !== "AbortError") setError("Share failed. Try downloading instead.");
    } finally {
      setBusy(false);
    }
  }

  const canWebShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <Modal
      open
      onClose={onClose}
      title={`Share ${mediaType === "movie" ? "movie" : "show"}`}
      size="md"
      panelClassName="sm:max-h-[94svh] md:w-fit md:max-w-full"
    >
      <div className="flex flex-col gap-4 md:flex-row md:gap-5">
        {/* The preview is the picture itself, drawn at a third of the download size. From md it
            is as tall as the window allows, or narrower when that would push out the controls. */}
        <div className="mx-auto aspect-[9/16] h-[max(16rem,min(calc(100svh-24rem),35rem))] shrink-0 overflow-hidden rounded-md border border-border-strong bg-surface-2 md:mx-0 md:h-[min(calc(94svh-6rem),calc((100svw-25rem)*16/9))]">
          {preview ? (
            <img src={preview} alt="Share card preview" className="h-full w-full" />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-text-faint">
              {previewLoading ? "Drawing preview…" : "Preview unavailable"}
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4 md:w-72">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs">
              <label htmlFor="share-caption" className="font-semibold text-white">Add a thought (optional)</label>
              <span className="tabular-nums text-text-muted">{caption.length}/125</span>
            </div>
            <textarea
              id="share-caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={125}
              rows={2}
              placeholder="A short thought about this one…"
              className="w-full resize-none rounded-md border border-field bg-surface-2 px-3 py-2 text-sm text-white placeholder:text-text-faint"
            />
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <div className="flex flex-col gap-2">
            <Button variant="primary" full icon={DownloadIcon} loading={busy} onClick={handleDownload}>
              Download
            </Button>
            {canWebShare && (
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
