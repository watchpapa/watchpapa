import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useSearchParamState } from "../../hooks/index.js";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import UpgradePromptToast from "../../components/subscription/UpgradePromptToast.jsx";
import AddToWatchlistButton from "../../components/watchlist/AddToWatchlistButton.jsx";
import { OverLimitBanner } from "../../components/ui/OverLimitBanner.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import PillTabs from "../../components/ui/PillTabs.jsx";
import Button from "../../components/ui/Button.jsx";
import IconButton from "../../components/ui/IconButton.jsx";
import Input from "../../components/ui/Input.jsx";
import Select from "../../components/ui/Select.jsx";
import Modal from "../../components/ui/Modal.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PosterThumb from "../../components/home/PosterThumb.jsx";
import { Skeleton } from "../../components/ui/Skeleton.jsx";
import { useWatchlists } from "../../features/watchlist/hooks/useWatchlists.js";
import { useWatchlistItems } from "../../features/watchlist/hooks/useWatchlistItems.js";
import { useOverageStatus } from "../../features/follows/hooks/useOverageStatus.js";
import { BookmarkIcon, EditIcon, EyeIcon, FilmIcon, PlusIcon, TrashIcon, TvIcon, XIcon } from "../../components/icons/index.jsx";
import { isMovieOut, isShowOut } from "../../lib/released.js";
import { useToday } from "../../hooks/useToday.js";

const SORT_OPTIONS = [
  { value: "added", label: "Date added" },
  { value: "rating", label: "Rating" },
];

const ITEM_GRID = "grid grid-cols-1 gap-x-8 border-t border-border lg:grid-cols-2 2xl:grid-cols-3";

function getTmdbVoteAvg(item) {
  const media = item.media_type === "movie" ? item.movie : item.show;
  return media?.tmdb_vote_avg ?? null;
}

function ItemRow({ item, onRemove, onMarkWatched, session, onMembershipChange }) {
  const today = useToday();
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const media = item.media_type === "movie" ? item.movie : item.show;
  const title = media?.title ?? media?.name ?? "Unknown";
  const date = media?.release_date ?? media?.first_air_date;
  const tmdbVote = getTmdbVoteAvg(item);
  const detailPath = item.media_type === "movie" ? `/movies/${item.tmdb_id}` : `/shows/${item.tmdb_id}`;
  const isOut = item.media_type === "movie"
    ? isMovieOut({ release_date: media?.date_primary ?? date, status: media?.status }, today)
    : isShowOut({ first_air_date: date }, today);

  return (
    <li className="flex gap-4 border-b border-border py-3">
      <Link to={detailPath} tabIndex={-1} aria-hidden="true">
        <PosterThumb posterPath={media?.poster_path} nsfw={media?.nsfw} className="h-[108px] w-[72px]" fallback={item.media_type === "movie" ? <FilmIcon size={18} /> : <TvIcon size={18} />} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <Link to={detailPath} className="line-clamp-2 font-bold leading-snug text-white underline-offset-4 hover:underline">{title}</Link>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-text-muted">
          <span>{item.media_type === "movie" ? "Movie" : "Show"}</span>
          {date && <span>{date.slice(0, 4)}</span>}
          {tmdbVote > 0 && <span>★ {Number(tmdbVote).toFixed(1)}</span>}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          {confirmingRemove ? (
            <>
              <Button variant="danger" size="xs" onClick={() => onRemove(item.id)}>Remove from list</Button>
              <Button variant="ghost" size="xs" onClick={() => setConfirmingRemove(false)}>Cancel</Button>
            </>
          ) : (
            <>
              {isOut && <Button variant="outline" size="xs" icon={EyeIcon} onClick={() => onMarkWatched(item.id)}>Watched</Button>}
              <AddToWatchlistButton mediaType={item.media_type} entityId={item.tmdb_id} session={session} onMembershipChange={onMembershipChange} compact />
              <IconButton label={`Remove ${title} from this list`} size="sm" onClick={() => setConfirmingRemove(true)} className="ml-auto h-8 w-8 hover:bg-red-950/50 hover:text-red-300">
                <TrashIcon size={14} />
              </IconButton>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

function InlineRename({ initialName, onSave, onCancel }) {
  const [value, setValue] = useState(initialName);
  const inputRef = useRef(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (value.trim()) onSave(value.trim()); }} className="flex w-full items-center gap-2 sm:max-w-md">
      <Input ref={inputRef} size="md" value={value} onChange={(e) => setValue(e.target.value)} maxLength={60} aria-label="Watchlist name" />
      <Button type="submit" size="md">Save</Button>
      <IconButton label="Cancel rename" size="md" onClick={onCancel}><XIcon size={16} /></IconButton>
    </form>
  );
}

function WatchlistsPage({ session }) {
  const { watchlists, isLoading: listsLoading, limitError, clearLimitError, createWatchlist, renameWatchlist, deleteWatchlist } = useWatchlists(session);
  const { status: overageStatus, isOverWatchlistLimit } = useOverageStatus(session);

  const [listParam, setListParam] = useSearchParamState("list", null);
  const [sortBy, setSortBy] = useSearchParamState("sort", "added");
  const [renaming, setRenaming] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [itemsRefreshKey, setItemsRefreshKey] = useState(0);
  const handleMembershipChange = useCallback(() => setItemsRefreshKey((k) => k + 1), []);

  useEffect(() => {
    const bump = () => setItemsRefreshKey((k) => k + 1);
    window.addEventListener("watchpapa:watchlist-item-removed", bump);
    return () => window.removeEventListener("watchpapa:watchlist-item-removed", bump);
  }, []);

  // Selected list = the `?list=` param when it names a real list, else auto-fall
  // to the first list (never written to the URL, so a bare /watchlists stays bare).
  const firstId = watchlists[0]?.id != null ? String(watchlists[0].id) : null;
  const paramIsValid = listParam != null && watchlists.some((w) => String(w.id) === listParam);
  const selectedId = paramIsValid ? listParam : firstId;

  // Tidy a stale `?list=` (deleted list, or a different account) out of the URL.
  useEffect(() => {
    if (listParam != null && !listsLoading && watchlists.length > 0 && !watchlists.some((w) => String(w.id) === listParam)) {
      setListParam(null);
    }
  }, [listParam, listsLoading, watchlists, setListParam]);

  const activeList = watchlists.find((w) => String(w.id) === selectedId) ?? null;
  const { items, isLoading: itemsLoading, removeItem, markWatched } = useWatchlistItems(activeList?.id ?? null, session, itemsRefreshKey);

  const sortedItems = useMemo(() => {
    const list = [...items];
    if (sortBy === "rating") {
      list.sort((a, b) => {
        const ra = getTmdbVoteAvg(a) ?? -1;
        const rb = getTmdbVoteAvg(b) ?? -1;
        return rb !== ra ? rb - ra : new Date(b.added_at) - new Date(a.added_at);
      });
    } else {
      list.sort((a, b) => new Date(b.added_at) - new Date(a.added_at));
    }
    return list;
  }, [items, sortBy]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    const { data, error } = await createWatchlist(newName.trim());
    setCreating(false);
    if (!error && data) { setNewName(""); setShowNewForm(false); setListParam(data.id); }
  };
  const handleRename = async (name) => { if (activeList) await renameWatchlist(activeList.id, name); setRenaming(false); };
  const handleDelete = async () => { if (activeList) await deleteWatchlist(activeList.id); setConfirmingDelete(false); setRenaming(false); };
  const handleTabSelect = (id) => { setListParam(id); setSortBy("added"); setRenaming(false); setConfirmingDelete(false); };

  return (
    <AppLayout session={session}>
      <PageHead title="My Watchlists" description="Manage your personal watchlists on watchpapa." path="/watchlists" noindex />
      {limitError && <UpgradePromptToast message={limitError} onDismiss={clearLimitError} session={session} />}

      <PageContainer width="wide">
        <PageHeader
          title="Watchlists"
          subtitle="Titles you plan to watch. Rating or logging a watch takes them off the list."
          size="lg"
          ruled
          actions={!showNewForm && <Button variant="outline" size="sm" icon={PlusIcon} onClick={() => setShowNewForm(true)}>New list</Button>}
        />

        {isOverWatchlistLimit && overageStatus && (
          <OverLimitBanner type="watchlists" current={overageStatus.watchlist_count} limit={overageStatus.watchlist_limit} tier={overageStatus.tier} />
        )}

        {showNewForm && (
          <form onSubmit={handleCreate} className="mb-5 flex gap-2 sm:max-w-md">
            <Input size="md" autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Watchlist name…" maxLength={60} className="min-w-0 flex-1" aria-label="New watchlist name" />
            <Button type="submit" size="md" loading={creating} disabled={!newName.trim()}>Create</Button>
            <IconButton label="Cancel" size="md" onClick={() => { setShowNewForm(false); setNewName(""); }}><XIcon size={16} /></IconButton>
          </form>
        )}

        {!listsLoading && watchlists.length > 0 && (
          <PillTabs
            aria-label="Watchlists"
            className="mb-5"
            tabs={watchlists.map((w) => ({ value: String(w.id), label: w.name }))}
            value={selectedId}
            onChange={handleTabSelect}
          />
        )}

        {!listsLoading && watchlists.length === 0 && !showNewForm && (
          <EmptyState
            icon={BookmarkIcon}
            title="No watchlists yet"
            description="Create one and add titles from any movie or show page."
            action={<Button icon={PlusIcon} onClick={() => setShowNewForm(true)}>Create your first watchlist</Button>}
          />
        )}

        {activeList && (
          <>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              {renaming ? (
                <InlineRename initialName={activeList.name} onSave={handleRename} onCancel={() => setRenaming(false)} />
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-sm text-text-dim">{items.length} title{items.length !== 1 ? "s" : ""}</p>
                    <label className="flex items-center gap-2 text-sm text-text-dim">
                      <span className="whitespace-nowrap">Sort by</span>
                      <Select size="sm" value={sortBy} onChange={setSortBy} options={SORT_OPTIONS} />
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" icon={EditIcon} onClick={() => setRenaming(true)}>Rename</Button>
                    <Button variant="outline" size="sm" icon={TrashIcon} onClick={() => setConfirmingDelete(true)} className="hover:border-red-600 hover:text-red-300">Delete list</Button>
                  </div>
                </>
              )}
            </div>

            {itemsLoading ? (
              <div className={ITEM_GRID}>
                {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="my-3 h-[108px]" />)}
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                compact
                title="This list is empty"
                description="Add movies or shows from their detail pages."
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button to="/movies" variant="secondary" size="sm">Browse movies</Button>
                    <Button to="/shows" variant="secondary" size="sm">Browse shows</Button>
                  </div>
                }
              />
            ) : (
              <ul className={ITEM_GRID}>
                {sortedItems.map((item) => (
                  <ItemRow key={item.id} item={item} onRemove={removeItem} onMarkWatched={markWatched} session={session} onMembershipChange={handleMembershipChange} />
                ))}
              </ul>
            )}
          </>
        )}
      </PageContainer>

      <Modal
        open={confirmingDelete}
        onClose={() => setConfirmingDelete(false)}
        title="Delete this watchlist?"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setConfirmingDelete(false)}>Cancel</Button>
            <Button variant="danger" size="sm" onClick={handleDelete}>Delete</Button>
          </div>
        }
      >
        <p className="text-sm text-text">“{activeList?.name}” and its {items.length} title{items.length !== 1 ? "s" : ""} will be removed. Ratings and watch history are not affected.</p>
      </Modal>
    </AppLayout>
  );
}

export default WatchlistsPage;
