import { useState } from "react";
import { Link } from "react-router-dom";
import Button from "../ui/Button.jsx";
import { tmdbImg } from "../../lib/tmdbImage.js";

// Portraits are tall, so a long cast would bury everything after it.
const FIRST_SHOWN = 12;

function CastGrid({ credits = [] }) {
  const [showAll, setShowAll] = useState(false);
  if (!credits.length) return null;
  const visible = showAll ? credits : credits.slice(0, FIRST_SHOWN);

  return (
    <>
      <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 xl:grid-cols-6">
        {visible.map((credit) => (
          <Link key={credit.id} to={`/people/${credit.personId}`} className="group min-w-0">
            <div className="aspect-[2/3] overflow-hidden rounded-md bg-surface-3">
              {credit.profilePath ? (
                <img src={tmdbImg(credit.profilePath, "w185")} alt={credit.name} className="h-full w-full object-cover" loading="lazy" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-text-faint">{credit.name?.[0] ?? "?"}</div>
              )}
            </div>
            <p className="mt-2 break-words text-sm font-semibold leading-tight text-white underline-offset-4 group-hover:underline">{credit.name}</p>
            {credit.character && <p className="line-clamp-2 text-xs leading-snug text-text-muted">{credit.character}</p>}
          </Link>
        ))}
      </div>
      {credits.length > FIRST_SHOWN && (
        <Button variant="outline" size="sm" className="mt-4" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show fewer" : `Show all ${credits.length}`}
        </Button>
      )}
    </>
  );
}

export default CastGrid;
