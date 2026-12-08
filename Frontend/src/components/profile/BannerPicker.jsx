import { useState } from "react";
import Cropper from "react-easy-crop";
import Button from "../ui/Button.jsx";
import Modal from "../ui/Modal.jsx";
import EmptyState from "../ui/EmptyState.jsx";
import { tmdbImg } from "../../lib/tmdbImage.js";
import PosterThumb from "../home/PosterThumb.jsx";
import { cn } from "../../lib/cn.js";
import { CheckIcon, EditIcon, FilmIcon } from "../icons/index.jsx";
import ProfileBanner from "./ProfileBanner.jsx";
import { BANNER_ASPECT, bannerSource } from "../../lib/profileBanner.js";

// Crop a 3:1 band out of the chosen artwork. react-easy-crop reports the
// selection in percent of the source image (`croppedArea`), which is exactly
// what ProfileBanner renders — no pixel export, no upload.
function CropModal({ url, initialCrop, saving, onCancel, onConfirm }) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState(null);
  return (
    <Modal
      open
      onClose={saving ? () => {} : onCancel}
      title="Crop your banner"
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button onClick={() => area && onConfirm(area)} disabled={!area} loading={saving}>Save banner</Button>
        </div>
      }
    >
      <div className="relative w-full overflow-hidden rounded-xl bg-black" style={{ aspectRatio: "16 / 9" }}>
        <Cropper
          image={url}
          crop={crop}
          zoom={zoom}
          aspect={BANNER_ASPECT}
          initialCroppedAreaPercentages={initialCrop ?? undefined}
          showGrid={false}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={(percentArea) => setArea(percentArea)}
        />
      </div>
      <label className="mt-4 block">
        <span className="text-xs font-semibold text-text-muted">Zoom</span>
        <input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="mt-1 w-full accent-brand" aria-label="Zoom" />
      </label>
      <p className="mt-2 text-xs text-text-faint">Drag to move, pinch or use the slider to zoom. The banner shows the middle of this band on wide screens.</p>
    </Modal>
  );
}

// "Profile banner" section on /profile/edit: pick which favourite backs the
// banner (or Auto = first favourite), preview it, and crop it.
function BannerPicker({ favourites, banner, saving, onSave }) {
  const [cropping, setCropping] = useState(false);
  const slots = [1, 2, 3, 4, 5].map((pos) => favourites.find((f) => f.position === pos) ?? null);
  const src = bannerSource(favourites, banner.position);

  if (!favourites.length) {
    return <EmptyState compact icon={FilmIcon} title="Add a favourite first" description="Your banner is built from one of your five favourites." />;
  }

  const choose = (position) => onSave({ position, crop: position === banner.position ? banner.crop : null });
  const tile = "relative w-16 shrink-0 rounded-sm sm:w-20";

  return (
    <div className="space-y-4">
      <ProfileBanner favourites={favourites} position={banner.position} crop={banner.crop} className="h-32 rounded-sm sm:h-44 lg:h-60">
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
          <span className="truncate text-sm font-semibold text-white drop-shadow">{src?.title ?? "No artwork"}</span>
          {src && (
            <Button variant="secondary" size="sm" icon={EditIcon} onClick={() => setCropping(true)} disabled={saving} className="pointer-events-auto">
              {banner.crop ? "Adjust crop" : "Crop"}
            </Button>
          )}
        </div>
      </ProfileBanner>

      <div>
        <p className="mb-2 text-sm text-text-dim">Artwork from one of your favourites: its backdrop, or its poster if it has none.</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => choose(null)}
            disabled={saving}
            aria-pressed={banner.position == null}
            className={cn(
              tile,
              "flex aspect-[2/3] flex-col items-center justify-center gap-1 border p-1 text-center text-xs font-semibold transition-colors",
              banner.position == null ? "border-ink text-white ring-1 ring-ink" : "border-border text-text-muted hover:border-border-hover",
            )}
          >
            Auto
            <span className="font-normal text-text-faint">first favourite</span>
          </button>
          {slots.map((fav, i) => {
            const pos = i + 1;
            const media = fav?.movie ?? fav?.show;
            const active = banner.position === pos;
            if (!media) return null;
            return (
              <button
                key={pos}
                type="button"
                onClick={() => choose(pos)}
                disabled={saving}
                aria-pressed={active}
                aria-label={media.title ?? media.name}
                title={media.title ?? media.name}
                className={cn(tile, active ? "ring-2 ring-ink ring-offset-2 ring-offset-bg" : "opacity-70 hover:opacity-100")}
              >
                <PosterThumb posterPath={media.poster_path} nsfw={media.nsfw} className="aspect-[2/3] w-full" fallback={<FilmIcon size={18} />} />
                {active && (
                  <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-on-ink"><CheckIcon size={12} strokeWidth={3} /></span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {cropping && src && (
        <CropModal
          url={tmdbImg(src.path, src.isBackdrop ? "w1280" : "w780")}
          initialCrop={banner.crop}
          saving={saving}
          onCancel={() => setCropping(false)}
          onConfirm={async (area) => {
            const { error } = await onSave({ position: banner.position, crop: { x: area.x, y: area.y, width: area.width, height: area.height } });
            if (!error) setCropping(false);
          }}
        />
      )}
    </div>
  );
}

export default BannerPicker;
