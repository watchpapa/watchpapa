import { Link } from "react-router-dom";
import PosterThumb from "../home/PosterThumb.jsx";
import { PlusIcon } from "../icons/index.jsx";
import { ProfileSectionHeading } from "./ProfileSection.jsx";

function EmptySlot({ isOwn }) {
  if (!isOwn) return <div />;
  return (
    <Link to="/profile/edit" className="flex aspect-[2/3] w-full flex-col items-center justify-center gap-1 rounded-sm border border-border text-center text-text-muted transition-colors hover:border-border-hover hover:text-white" aria-label="Add a favourite">
      <PlusIcon size={18} />
      <span className="hidden px-2 text-xs font-semibold sm:block">Add a favourite</span>
    </Link>
  );
}

function FavSlot({ fav, isOwn }) {
  if (!fav) return <EmptySlot isOwn={isOwn} />;

  const isMovie = fav.movie_id != null;
  const item = isMovie ? fav.movie : fav.show;
  const title = isMovie ? item?.title : item?.name;
  const to = isMovie ? `/movies/${item?.id}` : `/shows/${item?.id}`;

  return (
    <Link to={to} className="group block min-w-0" title={title} aria-label={title}>
      <PosterThumb posterPath={item?.poster_path} nsfw={item?.nsfw} size="w342" className="aspect-[2/3] w-full" fallback={<span className="p-2 text-center text-xs">{title}</span>} />
      <span className="mt-1.5 hidden truncate text-sm font-semibold text-white underline-offset-4 group-hover:underline sm:block">{title}</span>
    </Link>
  );
}

export function ProfileFavourites({ favourites, isOwn, username }) {
  const slots = [1, 2, 3, 4, 5].map((pos) => favourites.find((f) => f.position === pos) ?? null);
  if (!slots.some(Boolean)) return null;

  return (
    <section>
      <ProfileSectionHeading>{isOwn ? "Your favourites" : `@${username}'s favourites`}</ProfileSectionHeading>
      <div className="grid grid-cols-5 gap-2 sm:gap-4">
        {slots.map((fav, i) => <FavSlot key={i} fav={fav} isOwn={isOwn} />)}
      </div>
    </section>
  );
}
