import { useCallback, useEffect, useRef, useState } from "react";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import SectionTitle from "../../components/ui/SectionTitle.jsx";
import Button from "../../components/ui/Button.jsx";
import Input from "../../components/ui/Input.jsx";
import Select from "../../components/ui/Select.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import { ChevronLeftIcon, ChevronRightIcon } from "../../components/icons/index.jsx";
import { cn } from "../../lib/cn.js";
import { supabase } from "../../lib/supabase.js";
import { apiFetch } from "../../lib/api.js";
import { readStoredImportJob, writeStoredImportJob, clearStoredImportJob, ACTIVE_STATUSES } from "../../lib/importJob.js";

const filmKey = (i) => i.uri?.trim().toLowerCase() || `${i.name.toLowerCase()}|||${i.year}`;

// ── CSV parser ────────────────────────────────────────────────────────────────

function parseCsvLine(line) {
  const fields = [];
  let i = 0;
  while (i < line.length) {
    if (line[i] === '"') {
      let field = "";
      i++;
      while (i < line.length) {
        if (line[i] === '"' && line[i + 1] === '"') {
          field += '"';
          i += 2;
        } else if (line[i] === '"') {
          i++;
          break;
        } else {
          field += line[i++];
        }
      }
      fields.push(field);
      if (line[i] === ",") i++;
    } else {
      const end = line.indexOf(",", i);
      if (end === -1) {
        fields.push(line.slice(i));
        break;
      }
      fields.push(line.slice(i, end));
      i = end + 1;
    }
  }
  return fields;
}

function parseCsv(text) {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const nonEmpty = lines.filter((l) => l.trim());
  if (nonEmpty.length < 2) return [];
  const headers = parseCsvLine(nonEmpty[0]).map((h) => h.trim());
  return nonEmpty.slice(1).map((line) => {
    const values = parseCsvLine(line);
    return Object.fromEntries(headers.map((h, i) => [h, (values[i] ?? "").trim()]));
  });
}

// ── Format detection ──────────────────────────────────────────────────────────

function detectFormat(rows) {
  if (!rows.length) return null;
  const keys = Object.keys(rows[0]);
  if (keys.includes("MediaType") && keys.includes("WatchlistName")) return "watchpapa";
  if (keys.includes("Letterboxd URI")) {
    return keys.includes("Rating") ? "lb-ratings" : "lb-list";
  }
  return null;
}

// ── Parse into unified items ──────────────────────────────────────────────────

function parseLetterboxdRatings(rows) {
  return rows
    .filter((r) => r.Name && r.Year && r.Rating)
    .map((r) => ({
      name: r.Name,
      year: r.Year.slice(0, 4),
      uri: r["Letterboxd URI"]?.trim() || null,
      ratedAt: r.Date?.trim() || null,
      rating: Math.min(10, Math.max(1, Math.round(parseFloat(r.Rating) * 2))),
    }));
}

function parseLetterboxdList(rows) {
  return rows
    .filter((r) => r.Name && r.Year)
    .map((r) => ({
      name: r.Name,
      year: r.Year.slice(0, 4),
      uri: r["Letterboxd URI"]?.trim() || null,
    }));
}

function parseWatchpapaCsv(rows) {
  const ratings = [];
  const watchlistItems = [];
  for (const r of rows) {
    if (!r.Name || !r.Year) continue;
    const hasRating = r.Rating !== "" && r.Rating !== undefined;
    const hasWatchlist = r.WatchlistName !== "" && r.WatchlistName !== undefined;
    const isWatched = r.Watched === "true";
    if (hasRating) {
      const val = parseInt(r.Rating, 10);
      if (!isNaN(val) && val >= 1 && val <= 10) {
        ratings.push({ name: r.Name, year: r.Year.slice(0, 4), rating: val });
      }
    }
    if (hasWatchlist) {
      watchlistItems.push({
        name: r.Name,
        year: r.Year.slice(0, 4),
        watchlistName: r.WatchlistName,
        watched: isWatched,
      });
    }
  }
  return { ratings, watchlistItems };
}

// ── Step UI helpers ───────────────────────────────────────────────────────────

// ── Main component ────────────────────────────────────────────────────────────

const STEPS = { SOURCE: 0, UPLOAD: 1, CONFIGURE: 2, JOB: 3 };
const POLL_MS = 2000;

export default function ImportPage({ session }) {
  const uid = session?.user?.id;

  // Step state
  const [step, setStep] = useState(STEPS.SOURCE);
  const [source, setSource] = useState(null); // 'letterboxd' | 'watchpapa'

  // Parsed data
  const [lbRatings, setLbRatings] = useState([]); // [{name, year, rating}]
  const [lbWatchlist, setLbWatchlist] = useState([]); // [{name, year}]
  const [lbWatched, setLbWatched] = useState([]); // [{name, year}]
  const [parseError, setParseError] = useState(null);

  // Configuration
  const [includeRatings, setIncludeRatings] = useState(true);
  const [includeWatchlist, setIncludeWatchlist] = useState(true);
  const [includeWatched, setIncludeWatched] = useState(true);
  const [conflictMode, setConflictMode] = useState("skip");
  const [watchlists, setWatchlists] = useState([]);
  const [selectedWatchlistId, setSelectedWatchlistId] = useState("");
  const [newWatchlistName, setNewWatchlistName] = useState("");
  const [watchlistsLoading, setWatchlistsLoading] = useState(false);

  // Background job
  const [creatingJob, setCreatingJob] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [jobId, setJobId] = useState(null);
  const [job, setJob] = useState(null); // { status, done, total, unresolvedCount, unresolved, result, error }

  const fileInputRef = useRef(null);

  // Resume polling a job in flight from a previous visit/tab (see
  // Frontend/src/lib/importJob.js — the job itself lives server-side).
  useEffect(() => {
    if (!uid) return;
    const stored = readStoredImportJob();
    if (stored?.uid === uid && stored.jobId) {
      setJobId(stored.jobId);
      setStep(STEPS.JOB);
    }
  }, [uid]);

  // Poll job status while it's in flight.
  useEffect(() => {
    if (jobId == null) return undefined;
    let alive = true;
    const tick = async () => {
      try {
        const data = await apiFetch(`/api/import/jobs/${jobId}`, { session });
        if (!alive) return;
        setJob(data);
        if (!ACTIVE_STATUSES.has(data.status)) clearStoredImportJob();
      } catch {
        /* transient network error — keep polling */
      }
    };
    tick();
    const id = setInterval(tick, POLL_MS);
    return () => { alive = false; clearInterval(id); };
  }, [jobId, session]);

  // Load user's watchlists when reaching configure step
  useEffect(() => {
    if (step !== STEPS.CONFIGURE || !uid) return;
    setWatchlistsLoading(true);
    supabase
      .from("watchlist")
      .select("id, name")
      .eq("profile_id", uid)
      .order("created_at")
      .then(({ data }) => {
        setWatchlists(data ?? []);
        if (data?.length > 0) setSelectedWatchlistId(String(data[0].id));
        else {
          setSelectedWatchlistId("new");
          setNewWatchlistName(source === "letterboxd" ? "Letterboxd Import" : "Watchpapa Import");
        }
        setWatchlistsLoading(false);
      });
  }, [step, uid, source]);

  const handleFiles = useCallback((files) => {
    setParseError(null);
    const fileArr = Array.from(files);

    if (source === "watchpapa") {
      const f = fileArr[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        const rows = parseCsv(e.target.result);
        const fmt = detectFormat(rows);
        if (fmt !== "watchpapa") {
          setParseError("This doesn't look like a watchpapa CSV. Make sure you upload the exported file.");
          return;
        }
        const { ratings, watchlistItems } = parseWatchpapaCsv(rows);
        setLbRatings(ratings);
        setLbWatchlist(watchlistItems.filter((w) => !w.watched));
        setLbWatched(watchlistItems.filter((w) => w.watched));
        setStep(STEPS.CONFIGURE);
      };
      reader.readAsText(f);
      return;
    }

    // Letterboxd folder: find ratings.csv, watchlist.csv, watched.csv by name.
    // webkitdirectory gives relative paths like "letterboxd-user-date/ratings.csv".
    // We only want root-level files (no subdirectory like likes/, deleted/).
    const relevant = fileArr.filter((f) => {
      const parts = (f.webkitRelativePath || f.name).split("/");
      const name = parts[parts.length - 1].toLowerCase();
      const depth = parts.length; // 1 = direct file, 2 = one folder deep (root of zip), 3+ = subfolder
      return depth <= 2 && (name === "ratings.csv" || name === "watchlist.csv" || name === "watched.csv");
    });

    if (relevant.length === 0) {
      setParseError("No matching files found. Make sure you selected the unzipped Letterboxd folder (it should contain ratings.csv, watchlist.csv, watched.csv).");
      return;
    }

    let foundRatings = false, foundWatchlist = false, foundWatched = false;
    let pending = relevant.length;
    let errored = false;

    for (const f of relevant) {
      const fname = f.name.toLowerCase();
      const reader = new FileReader();
      reader.onload = (e) => {
        if (errored) return;
        const rows = parseCsv(e.target.result);

        if (fname === "ratings.csv") {
          setLbRatings(parseLetterboxdRatings(rows));
          foundRatings = true;
        } else if (fname === "watchlist.csv") {
          setLbWatchlist(parseLetterboxdList(rows));
          foundWatchlist = true;
        } else if (fname === "watched.csv") {
          setLbWatched(parseLetterboxdList(rows));
          foundWatched = true;
        }

        pending--;
        if (pending === 0) {
          if (!foundRatings && !foundWatchlist && !foundWatched) {
            setParseError("No recognizable Letterboxd CSV files found in that folder.");
            return;
          }
          setStep(STEPS.CONFIGURE);
        }
      };
      reader.onerror = () => {
        errored = true;
        setParseError("Failed to read a file. Please try again.");
      };
      reader.readAsText(f);
    }
  }, [source]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  const handleStart = async () => {
    const ratingSrc = includeRatings
      ? lbRatings.map(({ name, year, rating, uri, ratedAt }) => ({ name, year, value: rating, uri: uri ?? null, ratedAt: ratedAt ?? null }))
      : [];
    const watchlistSrc = [
      ...(includeWatchlist ? lbWatchlist.map(({ name, year, uri }) => ({ name, year, watched: false, uri: uri ?? null })) : []),
      ...(includeWatched ? lbWatched.map(({ name, year, uri }) => ({ name, year, watched: true, uri: uri ?? null })) : []),
    ];

    if (ratingSrc.length === 0 && watchlistSrc.length === 0) {
      setCreateError("Nothing to import. Select at least one data type above.");
      return;
    }

    const watchlistId = selectedWatchlistId === "new" ? null : parseInt(selectedWatchlistId, 10);
    const newWatchlistName_ = selectedWatchlistId === "new" ? (newWatchlistName.trim() || "Imported List") : null;

    // Dedupe to the unique film list the job resolves against.
    const uniqueMap = new Map(); // filmKey -> { name, year, uri }
    for (const it of [...ratingSrc, ...watchlistSrc]) {
      const k = filmKey(it);
      if (!uniqueMap.has(k)) uniqueMap.set(k, { name: it.name, year: it.year, uri: it.uri });
    }
    const uniqueFilms = [...uniqueMap.values()];

    setCreatingJob(true);
    setCreateError(null);
    try {
      const { jobId: newJobId } = await apiFetch("/api/import/jobs", {
        session,
        method: "POST",
        body: JSON.stringify({
          uniqueFilms,
          ratingsSrc: ratingSrc,
          watchlistSrc,
          watchlistId,
          newWatchlistName: newWatchlistName_,
          conflictMode,
        }),
      });
      writeStoredImportJob(newJobId, uid);
      setJobId(newJobId);
      setJob({ status: "pending", done: 0, total: uniqueFilms.length });
      setStep(STEPS.JOB);
    } catch (e) {
      setCreateError(e?.message ?? "Couldn't start the import. Please try again.");
    }
    setCreatingJob(false);
  };

  const hasWatchlistData = (lbWatchlist.length > 0) || (lbWatched.length > 0);

  const breadcrumbs = [
    { label: "Settings", to: "/settings" },
    { label: "Import data", to: "/import" },
  ];

  return (
    <AppLayout session={session} breadcrumbs={breadcrumbs}>
      <PageHead title="Import data" path="/import" noindex />
      <PageContainer width="reading">
        <PageHeader size="lg" ruled title="Import data" subtitle="Bring your ratings, watchlist and watch history from Letterboxd, or from an earlier watchpapa export." />

        {/* ── Step 0: Choose source ─────────────────────────────────────────── */}
        {step === STEPS.SOURCE && (
          <div>
            {SOURCES.map(({ value, label, hint }) => (
              <button
                key={value}
                type="button"
                onClick={() => { setSource(value); setStep(STEPS.UPLOAD); }}
                className="group flex w-full items-center justify-between gap-4 border-b border-border py-4 text-left"
              >
                <span className="min-w-0">
                  <span className="block text-lg font-extrabold text-white underline-offset-4 group-hover:underline">{label}</span>
                  <span className="block text-sm text-text-muted">{hint}</span>
                </span>
                <ChevronRightIcon className="shrink-0 text-text-muted" />
              </button>
            ))}
          </div>
        )}

        {/* ── Step 1: Upload ────────────────────────────────────────────────── */}
        {step === STEPS.UPLOAD && (
          <div className="space-y-6">
            {source === "letterboxd" ? (
              <>
                <section>
                  <SectionTitle>How to export from Letterboxd</SectionTitle>
                  <ol className="border-t border-border">
                    {LETTERBOXD_STEPS.map((text, index) => (
                      <li key={index} className="flex gap-4 border-b border-border py-2.5 text-sm text-text">
                        <span className="w-4 shrink-0 font-extrabold text-white">{index + 1}</span>
                        <span>{text}</span>
                      </li>
                    ))}
                  </ol>
                </section>
                <DropZone label="Select your unzipped Letterboxd folder" folder fileInputRef={fileInputRef} onFiles={handleFiles} onDrop={handleDrop} />
              </>
            ) : (
              <>
                <p className="text-sm text-text-muted">
                  Upload a <strong className="text-text">watchpapa-export-*.csv</strong> file you downloaded from Settings.
                </p>
                <DropZone label="Select your watchpapa CSV file" fileInputRef={fileInputRef} onFiles={handleFiles} onDrop={handleDrop} />
              </>
            )}
            {parseError && <ErrorNote>{parseError}</ErrorNote>}
            <Button variant="ghost" size="sm" icon={ChevronLeftIcon} onClick={() => setStep(STEPS.SOURCE)}>Back</Button>
          </div>
        )}

        {/* ── Step 2: Configure ─────────────────────────────────────────────── */}
        {step === STEPS.CONFIGURE && (
          <div className="space-y-8">
            <section>
              <SectionTitle>Detected data</SectionTitle>
              <div className="border-t border-border">
                <ChoiceRow title="Ratings" hint={filmCount(lbRatings.length)}>
                  <input type="checkbox" checked={includeRatings} onChange={(e) => setIncludeRatings(e.target.checked)} disabled={lbRatings.length === 0} className="h-4 w-4 accent-ink" />
                </ChoiceRow>
                <ChoiceRow title="Watchlist" hint={`${filmCount(lbWatchlist.length)} to watch`}>
                  <input type="checkbox" checked={includeWatchlist} onChange={(e) => setIncludeWatchlist(e.target.checked)} disabled={lbWatchlist.length === 0} className="h-4 w-4 accent-ink" />
                </ChoiceRow>
                <ChoiceRow title="Watched history" hint={`${filmCount(lbWatched.length)} already seen`}>
                  <input type="checkbox" checked={includeWatched} onChange={(e) => setIncludeWatched(e.target.checked)} disabled={lbWatched.length === 0} className="h-4 w-4 accent-ink" />
                </ChoiceRow>
              </div>
            </section>

            {includeRatings && lbRatings.length > 0 && (
              <section>
                <SectionTitle>Rating conflicts</SectionTitle>
                <div className="border-t border-border">
                  <ChoiceRow title="Skip existing ratings" hint="Keep your current watchpapa ratings unchanged">
                    <input type="radio" name="conflict" value="skip" checked={conflictMode === "skip"} onChange={() => setConflictMode("skip")} className="accent-ink" />
                  </ChoiceRow>
                  <ChoiceRow title="Overwrite existing ratings" hint="Replace your watchpapa ratings with imported ones">
                    <input type="radio" name="conflict" value="overwrite" checked={conflictMode === "overwrite"} onChange={() => setConflictMode("overwrite")} className="accent-ink" />
                  </ChoiceRow>
                </div>
              </section>
            )}

            {hasWatchlistData && (
              <section>
                <SectionTitle>Watchlist destination</SectionTitle>
                <div className="space-y-3 border-t border-border pt-3">
                  {watchlistsLoading ? (
                    <p className="text-sm text-text-faint">Loading watchlists…</p>
                  ) : (
                    <>
                      <Select
                        full
                        aria-label="Watchlist"
                        value={selectedWatchlistId}
                        onChange={setSelectedWatchlistId}
                        options={[...watchlists.map((w) => ({ value: String(w.id), label: w.name })), { value: "new", label: "+ Create new watchlist" }]}
                      />
                      {selectedWatchlistId === "new" && (
                        <Input size="md" value={newWatchlistName} onChange={(e) => setNewWatchlistName(e.target.value)} placeholder="Watchlist name" aria-label="Watchlist name" maxLength={100} className="rounded-sm" />
                      )}
                      <p className="text-xs text-text-faint">
                        Items already in the selected watchlist will be skipped (or upgraded to watched if applicable).
                      </p>
                    </>
                  )}
                </div>
              </section>
            )}

            {createError && <ErrorNote>{createError}</ErrorNote>}

            <div className="flex items-center gap-3">
              <Button onClick={handleStart} loading={creatingJob}>{creatingJob ? "Starting…" : "Start import"}</Button>
              <Button variant="ghost" icon={ChevronLeftIcon} onClick={() => { setStep(STEPS.UPLOAD); setParseError(null); }}>Back</Button>
            </div>
          </div>
        )}

        {/* ── Step 3: Job in progress / done / failed ─────────────────────── */}
        {step === STEPS.JOB && (
          <div className="space-y-6">
            {(!job || ACTIVE_STATUSES.has(job.status)) && (
              <section className="space-y-3" aria-live="polite">
                <SectionTitle>{job?.status === "committing" ? "Saving your import…" : "Matching your films…"}</SectionTitle>
                {job && job.total > 0 && (
                  <div className="h-2 overflow-hidden bg-surface-3">
                    <div className="h-full bg-ink" style={{ width: `${Math.min(100, (job.done / job.total) * 100)}%` }} />
                  </div>
                )}
                <p className="text-sm text-text-muted">
                  {job ? `${job.done}/${job.total} films matched. ` : ""}
                  Your import is running in the background, so you can close this page. Check back here anytime to see progress.
                </p>
                {job?.result && (job.result.ratingsImported > 0 || job.result.watchlistAdded > 0) && (
                  <p className="text-xs text-text-muted">
                    Already on your profile: {job.result.ratingsImported} rating{job.result.ratingsImported !== 1 ? "s" : ""}, {job.result.watchlistAdded} watchlist item{job.result.watchlistAdded !== 1 ? "s" : ""} so far.
                  </p>
                )}
              </section>
            )}

            {job?.status === "done" && (
              <section className="space-y-2">
                <SectionTitle>Import complete</SectionTitle>
                <p className="text-sm text-text-muted">
                  {job.result ? (
                    <>
                      <span className="font-bold text-white">{job.result.ratingsImported}</span> rating{job.result.ratingsImported !== 1 ? "s" : ""} imported
                      {job.result.ratingsSkipped > 0 && <> ({job.result.ratingsSkipped} skipped)</>}
                      {", "}
                      <span className="font-bold text-white">{job.result.watchlistAdded}</span> watchlist item{job.result.watchlistAdded !== 1 ? "s" : ""} added
                      {job.result.watchlistSkipped > 0 && <> ({job.result.watchlistSkipped} skipped)</>}.
                    </>
                  ) : "Your data has been imported."}
                </p>
                {job.unresolved?.length > 0 && (
                  <details className="text-sm text-text-muted">
                    <summary className="cursor-pointer">
                      {job.unresolved.length} film{job.unresolved.length !== 1 ? "s" : ""} couldn&apos;t be matched on TMDB
                    </summary>
                    <ul className="mt-2 max-h-60 overflow-y-auto border-t border-border">
                      {job.unresolved.map((u) => <li key={u} className="border-b border-border py-1.5">{u}</li>)}
                    </ul>
                  </details>
                )}
              </section>
            )}

            {job?.status === "failed" && (
              <ErrorNote>Import failed. {job.error || "Something went wrong. Please try again."}</ErrorNote>
            )}

            {job?.status === "cancelled" && (
              <p className="text-sm text-text-muted">This import was cancelled.</p>
            )}

            {job && !ACTIVE_STATUSES.has(job.status) && (
              <div className="flex flex-wrap items-center gap-3">
                <Button to="/watchlists">View watchlists</Button>
                <Button to="/settings" variant="outline">Back to Settings</Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setStep(STEPS.SOURCE);
                    setSource(null);
                    setLbRatings([]); setLbWatchlist([]); setLbWatched([]);
                    setCreateError(null); setJobId(null); setJob(null);
                    setParseError(null);
                  }}
                >
                  Import more
                </Button>
              </div>
            )}
          </div>
        )}
      </PageContainer>
    </AppLayout>
  );
}

const SOURCES = [
  { value: "letterboxd", label: "Letterboxd", hint: "Import ratings, watchlist and watched history from your Letterboxd data export." },
  { value: "watchpapa", label: "watchpapa CSV", hint: "Re-import a previously exported watchpapa CSV file." },
];

const LETTERBOXD_STEPS = [
  <>Go to <strong>letterboxd.com</strong>.</>,
  <>Go to <strong>Settings</strong>.</>,
  <>Open the <strong>DATA</strong> tab.</>,
  <>Press <strong>Export your data</strong> and wait for the email with a download link.</>,
  <>Download and <strong>unzip</strong> the file. You’ll get a folder containing several CSV files.</>,
  <>Click the upload area below and <strong>select the unzipped folder</strong>. watchpapa will find the right files automatically.</>,
];

const filmCount = (count) => `${count} film${count !== 1 ? "s" : ""}`;

function ChoiceRow({ title, hint, children }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 border-b border-border py-3">
      <span className="min-w-0">
        <span className="block font-bold text-white">{title}</span>
        <span className="block text-sm text-text-muted">{hint}</span>
      </span>
      {children}
    </label>
  );
}

// ── Drop zone ─────────────────────────────────────────────────────────────────

function DropZone({ label, folder, fileInputRef, onFiles, onDrop }) {
  const [dragging, setDragging] = useState(false);

  return (
    <>
      <button
        type="button"
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { setDragging(false); onDrop(e); }}
        onClick={() => fileInputRef.current?.click()}
        className={cn(
          "flex w-full flex-col items-center gap-1 rounded-sm border border-dashed p-8 text-center transition-colors",
          dragging ? "border-ink bg-surface-2" : "border-field hover:border-ink",
        )}
      >
        <span className="font-bold text-white">{label}</span>
        <span className="text-sm text-text-muted">{folder ? "Drag the folder here, or select to browse" : "Drag the file here, or select to browse"}</span>
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept={folder ? undefined : ".csv"}
        {...(folder ? { webkitdirectory: "", directory: "" } : { multiple: true })}
        className="hidden"
        onChange={(e) => onFiles(e.target.files)}
      />
    </>
  );
}
