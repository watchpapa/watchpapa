import { useCallback } from "react";
import ShareCardModal from "../ui/ShareCardModal.jsx";
import { generateTopShareCard } from "./generateTopShareCard.js";
import { useCurrentUser } from "../../features/profile/CurrentUserContext.jsx";
import { TOP_KINDS } from "../../features/top/topKinds.js";

export default function TopShareModal({ kind, entries, onClose }) {
  const { username } = useCurrentUser();
  const { heading } = TOP_KINDS[kind];

  const draw = useCallback(
    (formatName, scale) =>
      generateTopShareCard({ formatName, scale, heading, address: `watchpapa.tv/top/${kind}`, username, entries }),
    [heading, kind, username, entries],
  );

  return (
    <ShareCardModal
      onClose={onClose}
      title="Share your progress"
      previewAlt={`${heading} card preview`}
      fileName={`${username}-top-100-${kind}.png`}
      shareTitle={`${username} on the watchpapa ${heading}`}
      draw={draw}
    />
  );
}
