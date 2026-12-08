import { useCallback } from "react";
import { generateProfileShareCard } from "./generateProfileShareCard.js";
import { usePreferences } from "../../features/preferences/PreferencesContext.jsx";
import ShareCardModal from "../ui/ShareCardModal.jsx";

const posterOf = (favourite) => {
  const title = favourite.movie ?? favourite.show;
  return { posterPath: title?.poster_path, nsfw: title?.nsfw };
};

export default function ProfileShareModal({ onClose, profile, favourites, basic, genreStats, decadeStats }) {
  const { blurNsfw } = usePreferences();

  const draw = useCallback(
    (formatName, scale) =>
      generateProfileShareCard({ formatName, scale, profile, favourites: favourites.map(posterOf), basic, genreStats, decadeStats, blurNsfw }),
    [profile, favourites, basic, genreStats, decadeStats, blurNsfw],
  );

  return (
    <ShareCardModal
      onClose={onClose}
      title="Share profile"
      previewAlt="Profile card preview"
      fileName={`${profile.username}-watchpapa.png`}
      shareTitle={`${profile.username} on watchpapa`}
      draw={draw}
    />
  );
}
