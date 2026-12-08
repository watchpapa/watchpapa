import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSearch } from "../../features/search/hooks/useSearch.js";
import { useCollectionSearch } from "../../features/collection/hooks/useCollectionSearch.js";
import { tmdbImg } from "../../lib/tmdbImage.js";

function SearchIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.35-4.35" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="animate-spin">
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
    </svg>
  );
}

function FilmIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="6" width="20" height="14" rx="2" />
      <path d="M8 6V4M16 6V4M2 10h20" />
    </svg>
  );
}

function PersonIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

// Room for both kinds without the list needing to scroll on most screens.
const TITLE_SUGGESTIONS = 5;
const COLLECTION_SUGGESTIONS = 2;

const asSuggestion = (collection) => ({
  type: "collection",
  tmdbId: collection.id,
  title: collection.name,
  posterPath: collection.poster_path,
});

function routeFor(item) {
  if (item.type === "collection") return `/collections/${item.tmdbId}`;
  if (item.type === "movie") return `/movies/${item.tmdbId}`;
  if (item.type === "show") return `/shows/${item.tmdbId}`;
  return `/people/${item.tmdbId}`;
}

function SkeletonRows({ count = 4 }) {
  return (
    <div className="py-1">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-2">
          <div className="h-[54px] w-[36px] flex-shrink-0 animate-pulse rounded-md bg-surface-3" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-3/4 animate-pulse rounded bg-surface-3" />
            <div className="h-4 w-10 animate-pulse rounded-full bg-surface-3" />
          </div>
        </div>
      ))}
    </div>
  );
}

function GroupLabel({ label }) {
  return (
    <div className="px-3 py-1.5 text-xs font-bold first-letter:capitalize text-text-faint">
      {label}
    </div>
  );
}

function ResultRow({ item, isActive, onSelect }) {
  const imgSrc = tmdbImg(item.posterPath, "w92");

  return (
    <div
      role="option"
      aria-selected={isActive}
      onMouseDown={(e) => {
        e.preventDefault();
        onSelect(item);
      }}
      className={`flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors ${
        isActive ? "bg-surface-3" : "hover:bg-surface-3"
      }`}
    >
      <div className="h-[54px] w-[36px] flex-shrink-0 overflow-hidden rounded-md bg-surface-2">
        {imgSrc ? (
          <img src={imgSrc} alt={item.title} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-text-faint">
            {item.type === "person" ? <PersonIcon /> : <FilmIcon />}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-white leading-tight">{item.title}</p>
        {item.year && (
          <span className="mt-1 inline-block rounded-full bg-surface-3 px-2 py-0.5 text-xs font-medium text-text-dim">
            {item.year}
          </span>
        )}
      </div>

      <span className="flex-shrink-0 text-xs font-bold first-letter:capitalize text-text-faint">
        {item.type === "show" ? "TV" : item.type}
      </span>
    </div>
  );
}

function SearchBar({ value, onChange, autoFocus = false, maxWidthClass = "max-w-[560px]", dense = false, showDropdown = true }) {
  const navigate = useNavigate();
  const { results, isLoading, status } = useSearch(value);
  // Not asked where there is no dropdown to put them in.
  const collections = useCollectionSearch(showDropdown ? value : "");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isOpen, setIsOpen] = useState(false);
  // Gates the dropdown behind an actual user action (typing or focusing the
  // field) rather than just "there happens to be a valid query + results".
  // Without this, a page that mounts SearchBar with a query already in its
  // value (SearchPage, reading ?q= from the URL) would pop the suggestions
  // dropdown open immediately on load/navigation, on top of the full results
  // already shown below it.
  const [hasInteracted, setHasInteracted] = useState(false);
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);

  const trimmed = (value ?? "").trim();
  const searchPath = `/search?q=${encodeURIComponent(trimmed)}`;

  useEffect(() => {
    // On the /search page itself the full results grid is already right below
    // the field, so the typeahead dropdown would just duplicate it — that
    // instance passes showDropdown={false} to suppress it entirely.
    const shouldOpen = showDropdown && hasInteracted && trimmed.length >= 2 && status !== "idle";
    setIsOpen(shouldOpen);
    setActiveIndex(-1);
  }, [trimmed, status, hasInteracted, showDropdown, collections.results.length]);

  useEffect(() => {
    function onPointerDown(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen]);

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") {
        setIsOpen(false);
        inputRef.current?.blur();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Worker already returns TMDB's own relevance order (via /search/multi) —
  // no client-side re-sort here. Cap the preview list; the full, uncapped set
  // lives on /search.
  const flatResults = [
    ...results.slice(0, TITLE_SUGGESTIONS),
    ...(collections.isLoading ? [] : collections.results.slice(0, COLLECTION_SUGGESTIONS).map(asSuggestion)),
  ];
  const isSearching = status === "loading" || collections.isLoading;

  // total navigable slots: flatResults + 1 for "Explore more"
  const totalSlots = flatResults.length + 1;
  const exploreSlot = flatResults.length; // last slot index

  function goToSearchPage() {
    setIsOpen(false);
    navigate(searchPath);
  }

  function handleSelect(item) {
    setIsOpen(false);
    navigate(routeFor(item));
  }

  function handleKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (!isOpen || trimmed.length < 2) return;
      if (activeIndex >= 0 && activeIndex < flatResults.length) {
        const item = flatResults[activeIndex];
        if (item) handleSelect(item);
      } else {
        // no item selected, or "Explore more" is selected
        goToSearchPage();
      }
      return;
    }

    if (!isOpen) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, totalSlots - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    }
  }

  return (
    <div ref={wrapperRef} className={`relative w-full ${maxWidthClass}`}>
      <span className={`pointer-events-none absolute inset-y-0 flex items-center text-text-faint ${dense ? "left-3" : "left-4"}`}>
        <SearchIcon />
      </span>

      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => {
          setHasInteracted(true);
          onChange(e);
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          setHasInteracted(true);
          if (trimmed.length >= 2 && status !== "idle") setIsOpen(true);
        }}
        autoFocus={autoFocus}
        placeholder="Search titles, people, collections…"
        autoComplete="off"
        role="combobox"
        aria-expanded={isOpen}
        aria-autocomplete="list"
        className={`w-full border border-field bg-surface-2 text-sm text-white placeholder-text-faint outline-none transition focus:border-border-hover focus:bg-surface-2 focus:ring-2 focus:ring-ink/50 ${
          dense ? "rounded-xl py-1.5 pl-9 pr-8 text-[13px]" : "rounded-2xl py-3.5 pl-11 pr-10"
        }`}
      />

      {isLoading && (
        <span className={`pointer-events-none absolute inset-y-0 flex items-center text-text-faint ${dense ? "right-3" : "right-4"}`}>
          <SpinnerIcon />
        </span>
      )}

      {isOpen && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-[min(36rem,70svh)] overflow-y-auto rounded-2xl border border-border bg-surface-2 shadow-2xl"
        >
          {isSearching && flatResults.length === 0 ? (
            <SkeletonRows count={4} />
          ) : flatResults.length === 0 ? (
            <p className="px-4 py-4 text-center text-sm text-text-faint">
              No results for &ldquo;{trimmed}&rdquo;
            </p>
          ) : (
            <div>
              {flatResults.map((item, i) => (
                <ResultRow
                  key={`${item.type}-${item.tmdbId}`}
                  item={item}
                  isActive={i === activeIndex}
                  onSelect={handleSelect}
                />
              ))}
            </div>
          )}

          {/* Explore more — always last */}
          <div className="mx-3 border-t border-border" />
          <div
            role="option"
            aria-selected={activeIndex === exploreSlot}
            onMouseDown={(e) => {
              e.preventDefault();
              goToSearchPage();
            }}
            className={`flex cursor-pointer items-center gap-2 px-3 py-3 text-sm font-semibold transition-colors ${
              activeIndex === exploreSlot
                ? "bg-surface-3 text-white"
                : "text-text-dim hover:bg-surface-3 hover:text-white"
            }`}
          >
            <SearchIcon />
            <span>Explore all results for &ldquo;{trimmed}&rdquo;</span>
            <ArrowRightIcon />
          </div>
        </div>
      )}
    </div>
  );
}

export default SearchBar;
