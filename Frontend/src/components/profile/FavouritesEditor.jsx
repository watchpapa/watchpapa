import { useState } from "react";
import MediaSearchModal from "../ui/MediaSearchModal.jsx";
import PosterThumb from "../home/PosterThumb.jsx";
import { PlusIcon, XIcon } from "../icons/index.jsx";

function Slot({ fav, onPick, onRemove }) {
  const item = fav?.movie ?? fav?.show;
  const title = fav?.movie ? fav.movie.title : fav?.show?.name;

  if (!fav) {
    return (
      <button type="button" onClick={onPick} aria-label="Add a favourite" className="flex aspect-[2/3] w-full flex-col items-center justify-center gap-1 rounded-sm border border-border text-text-muted transition-colors hover:border-border-hover hover:text-white">
        <PlusIcon size={18} />
        <span className="hidden px-2 text-xs font-semibold sm:block">Add a favourite</span>
      </button>
    );
  }

  return (
    <div className="relative min-w-0">
      <button type="button" onClick={onPick} aria-label={`Change ${title}`} title={`Change ${title}`} className="group block w-full text-left">
        <PosterThumb posterPath={item?.poster_path} nsfw={item?.nsfw} size="w342" className="aspect-[2/3] w-full" fallback={<span className="p-2 text-center text-xs">{title}</span>} />
        <span className="mt-1.5 hidden truncate text-sm font-semibold text-white underline-offset-4 group-hover:underline sm:block">{title}</span>
      </button>
      <button type="button" onClick={onRemove} aria-label={`Remove ${title}`} title="Remove" className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-sm bg-bg/90 text-text-muted transition-colors hover:text-white sm:h-8 sm:w-8">
        <XIcon size={14} />
      </button>
    </div>
  );
}

// 5-slot favourites editor used on /profile/edit.
// favourites + setFavourite come from useEditProfile.
export function FavouritesEditor({ favourites, setFavourite }) {
  const [pickingSlot, setPickingSlot] = useState(null);

  const handleSelect = async (item) => {
    await setFavourite(pickingSlot, item);
    setPickingSlot(null);
  };

  return (
    <>
      {pickingSlot !== null && (
        <MediaSearchModal onSelect={handleSelect} onClose={() => setPickingSlot(null)} />
      )}
      <div className="grid grid-cols-5 gap-2 sm:gap-4">
        {[1, 2, 3, 4, 5].map((pos) => (
          <Slot key={pos} fav={favourites.find((f) => f.position === pos) ?? null} onPick={() => setPickingSlot(pos)} onRemove={() => setFavourite(pos, null)} />
        ))}
      </div>
    </>
  );
}
