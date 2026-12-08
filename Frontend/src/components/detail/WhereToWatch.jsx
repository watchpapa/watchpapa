// "Where to watch" panel for a movie/show detail page — streaming providers by
// region (JustWatch data via TMDB, see worker/src/tmdb/normalize.js
// compactWatchProviders). Region tabs default to the user's watch-region
// preferences; a signed-out visitor (or a user with no regions set) falls back
// to a plain <select> over whatever regions the title actually has data for.
// With only one chosen region to show there are no tabs, so a sentence names it.
// When none of the user's chosen regions have data, an "other countries" popup
// lets them page (arrows) or search through the regions that do.
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { tmdbImg } from "../../lib/tmdbImage.js";
import { usePreferences } from "../../features/preferences/PreferencesContext.jsx";
import PillTabs from "../ui/PillTabs.jsx";
import { JUSTWATCH_ATTRIBUTION_URL, TMDB_ATTRIBUTION_URL } from "../../lib/constants.js";
import { shownRegion, soleRegionNote } from "../../lib/watchRegions.js";

// Country names come from the browser, so a detail page needs no API call for them.
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
function regionName(code) {
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

const BUCKETS = [
  { key: "flatrate", label: "Stream" },
  { key: "free", label: "Free" },
  { key: "ads", label: "Free with ads" },
  { key: "rent", label: "Rent" },
  { key: "buy", label: "Buy" },
];

function ProviderLogo({ provider, mine }) {
  const imgSrc = tmdbImg(provider.logo_path, "w92");
  return (
    <li title={provider.name} className={`h-9 w-9 overflow-hidden rounded-md bg-surface-3 ${mine ? "outline outline-2 outline-offset-2 outline-ink" : ""}`}>
      {imgSrc ? (
        <img src={imgSrc} alt={provider.name} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-xs text-text-muted">{provider.name.slice(0, 2)}</span>
      )}
    </li>
  );
}

// The Stream/Free/Rent/Buy buckets for one region. Shared by the main panel
// and the other-countries popup so both render identically.
function RegionBuckets({ regionData, data, watchProviders }) {
  if (!regionData) return <p className="text-sm text-text-faint">No streaming data for this region.</p>;
  const providerName = (id) => data.providers[id]?.name ?? String(id);
  const providerLogo = (id) => data.providers[id]?.logo_path ?? null;
  return (
    <div className="space-y-3">
      {BUCKETS.map(({ key, label }) => {
        const ids = regionData[key];
        if (!ids || ids.length === 0) return null;
        const sorted = [...ids].sort((a, b) => (watchProviders.includes(b) ? 1 : 0) - (watchProviders.includes(a) ? 1 : 0));
        return (
          <div key={key} className="flex gap-3">
            <p className="w-16 shrink-0 pt-2 text-sm text-text-muted">{label}</p>
            <ul className="flex min-w-0 flex-wrap gap-2">
              {sorted.map((id) => (
                <ProviderLogo
                  key={id}
                  provider={{ name: providerName(id), logo_path: providerLogo(id) }}
                  mine={watchProviders.includes(id)}
                />
              ))}
            </ul>
          </div>
        );
      })}
      {watchProviders.some((id) => Object.values(regionData).flat().includes(id)) && (
        <p className="text-xs text-text-dim">Outlined: services you have in Settings.</p>
      )}
    </div>
  );
}

function ChevronLeft() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}
function ChevronRight() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

// Popup over every region the title has data for: ←/→ (buttons or arrow keys)
// step through them, the search box jumps to a specific country by name/code.
// Portaled to <body>: the panel it's opened from sits inside a ContentPanel
// with, which makes that panel the containing block for
// position:fixed — rendered in place, the overlay was clipped to the panel and
// sat underneath the sections below it.
function OtherCountriesModal(props) {
  return createPortal(<OtherCountriesDialog {...props} />, document.body);
}

function OtherCountriesDialog({ regions, regionName, data, watchProviders, onClose }) {
  const [index, setIndex] = useState(0);
  const [query, setQuery] = useState("");
  const code = regions[index];

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return regions.filter((r) => r.toLowerCase() === q || regionName(r).toLowerCase().includes(q)).slice(0, 8);
  }, [query, regions, regionName]);

  const prev = () => setIndex((i) => (i - 1 + regions.length) % regions.length);
  const next = () => setIndex((i) => (i + 1) % regions.length);

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") onClose();
      if (e.target?.tagName === "INPUT") return; // don't hijack caret movement in the search box
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, regions.length]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4" onClick={onClose}>
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-2xl border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Availability in other countries"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border/50 px-5 py-4">
          <div>
            <h2 className="text-base font-extrabold text-white">Available in other countries</h2>
            <p className="text-[11px] text-text-faint">{regions.length} countries have streaming options</p>
          </div>
          <button type="button" onClick={onClose} className="text-xs text-text-dim transition hover:text-white" aria-label="Close">
            Close
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div className="relative">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a country…"
              autoFocus
              className="w-full rounded-md border border-field bg-surface-2 px-3 py-2 text-sm text-white placeholder-text-faint outline-none transition focus:border-border-hover"
            />
            {matches.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-border bg-surface-2 shadow-2xl">
                {matches.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { setIndex(regions.indexOf(r)); setQuery(""); }}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-white transition hover:bg-surface-3"
                  >
                    <span>{regionName(r)}</span>
                    <span className="text-xs font-bold text-text-faint">{r}</span>
                  </button>
                ))}
              </div>
            )}
            {query.trim() && matches.length === 0 && (
              <p className="mt-1.5 text-[11px] text-text-faint">No country matching &ldquo;{query.trim()}&rdquo; has this title.</p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-border/50 bg-bg p-1">
            <button type="button" onClick={prev} className="flex h-8 w-8 items-center justify-center rounded-lg text-text-dim transition hover:bg-surface-3 hover:text-white" aria-label="Previous country">
              <ChevronLeft />
            </button>
            <div className="min-w-0 text-center">
              <p className="truncate text-sm font-semibold text-white">{regionName(code)}</p>
              <p className="text-xs text-text-faint">{code}, {index + 1} of {regions.length}</p>
            </div>
            <button type="button" onClick={next} className="flex h-8 w-8 items-center justify-center rounded-lg text-text-dim transition hover:bg-surface-3 hover:text-white" aria-label="Next country">
              <ChevronRight />
            </button>
          </div>

          <RegionBuckets regionData={data.regions[code]} data={data} watchProviders={watchProviders} />

          {data.regions[code]?.link && (
            <a href={data.regions[code].link} target="_blank" rel="noopener noreferrer" className="block text-xs text-text-faint underline hover:text-white">
              All options for {regionName(code)} on {new URL(TMDB_ATTRIBUTION_URL).hostname}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function WhereToWatch({ data }) {
  const { effectiveWatchRegions, watchProviders, anonRegion, setAnonRegion, isAuthenticated } = usePreferences();
  const availableRegions = useMemo(() => Object.keys(data?.regions ?? {}).sort(), [data]);

  const chosenRegions = isAuthenticated ? effectiveWatchRegions : anonRegion ? [anonRegion] : [];
  const preferredRegions = chosenRegions.filter((r) => availableRegions.includes(r));
  const [pickedRegion, setPickedRegion] = useState(null);
  const [showOthers, setShowOthers] = useState(false);
  const active = shownRegion(pickedRegion, chosenRegions, availableRegions);
  const regionNote = soleRegionNote(chosenRegions, availableRegions, regionName);

  if (!data || availableRegions.length === 0) return null;

  const regionData = active ? data.regions[active] : null;
  // The user picked regions but this title has data in none of them.
  const unavailableInChosen = chosenRegions.length > 0 && preferredRegions.length === 0;
  const otherRegions = availableRegions.filter((r) => !preferredRegions.includes(r));

  return (
    <div>
      {unavailableInChosen ? (
        <div className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
          <p className="text-sm font-semibold text-amber-300">
            Not available in {chosenRegions.map(regionName).join(", ")}
          </p>
          <p className="mt-0.5 text-xs text-text-dim">
            It is streaming in {availableRegions.length} other {availableRegions.length === 1 ? "country" : "countries"}.
          </p>
          <button
            type="button"
            onClick={() => setShowOthers(true)}
            className="mt-2 rounded-lg border border-amber-500/50 bg-surface-2 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:border-amber-400 hover:text-white"
          >
            See where it&rsquo;s available
          </button>
        </div>
      ) : (
        <>
          {regionNote && <p className="mb-3 text-sm text-text-muted">{regionNote}</p>}

          {preferredRegions.length > 1 && (
            <PillTabs
              size="sm"
              aria-label="Watch region"
              className="mb-3 w-fit max-w-full"
              tabs={preferredRegions.map((r) => ({ value: r, label: r }))}
              value={active}
              onChange={setPickedRegion}
            />
          )}

          {preferredRegions.length === 0 && (
            <div className="mb-3 flex items-center gap-2">
              <label className="text-xs text-text-dim">Region:</label>
              <select
                value={active ?? ""}
                onChange={(e) => { setPickedRegion(e.target.value); if (!isAuthenticated) setAnonRegion(e.target.value); }}
                className="h-8 rounded-md border border-field bg-surface-3 px-2 text-xs text-white"
              >
                {availableRegions.map((r) => (
                  <option key={r} value={r}>{regionName(r)} ({r})</option>
                ))}
              </select>
            </div>
          )}
        </>
      )}

      {!unavailableInChosen && <RegionBuckets regionData={regionData} data={data} watchProviders={watchProviders} />}

      <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-faint">
        {!unavailableInChosen && otherRegions.length > 0 && (
          <>
            <button type="button" onClick={() => setShowOthers(true)} className="min-h-8 underline hover:text-white">
              Other countries ({otherRegions.length})
            </button>
          </>
        )}
        {!unavailableInChosen && regionData?.link && (
          <>
            <a href={regionData.link} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
              All options on {new URL(TMDB_ATTRIBUTION_URL).hostname}
            </a>
          </>
        )}
        <span>
          Streaming availability powered by{" "}
          <a href={JUSTWATCH_ATTRIBUTION_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
            JustWatch
          </a>
        </span>
      </p>

      {showOthers && (
        <OtherCountriesModal
          regions={unavailableInChosen ? availableRegions : otherRegions}
          regionName={regionName}
          data={data}
          watchProviders={watchProviders}
          onClose={() => setShowOthers(false)}
        />
      )}
    </div>
  );
}

export default WhereToWatch;
