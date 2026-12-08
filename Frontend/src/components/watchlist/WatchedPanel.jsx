import { useRef, useState } from "react";
import ActionChip from "../ui/ActionChip.jsx";
import Button from "../ui/Button.jsx";
import IconButton from "../ui/IconButton.jsx";
import Popover from "../ui/Popover.jsx";
import Sheet from "../ui/Sheet.jsx";
import { CheckIcon, EyeIcon, TrashIcon } from "../icons/index.jsx";
import { useIsPhone } from "../../hooks/useMediaQuery.js";
import { localDay } from "../../lib/watchActivity.js";
import { rangeProblem } from "../../lib/watchProgress.js";

function fmtDate(isoDate) {
  if (!isoDate) return "";
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

// No year: it has to fit under a button.
const fmtMonthDay = (isoDate) => new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const fmtRange = (from, to) => {
  if (!to) return "No date";
  return from && from !== to ? `${fmtDate(from)} to ${fmtDate(to)}` : fmtDate(to);
};

const today = () => localDay(Date.now());

// What a season or show is made of, for the line about its logged parts.
const PARTS = { season: "episode", show: "season" };

const HEADING = "text-xs font-semibold text-text-faint";

const NO_DATE_LABEL = "I don't remember when";
const TEXT_BUTTON = "text-xs font-semibold text-text-muted underline underline-offset-4 hover:text-white disabled:opacity-50";

// Logs the title as watched with no date. Offered until it has such an entry.
function UndatedButton({ entries, busy, onSave }) {
  if (entries.some((entry) => entry.is_undated)) return null;
  return (
    <button type="button" className={TEXT_BUTTON} disabled={busy} onClick={() => onSave({ isUndated: true })}>
      {NO_DATE_LABEL}
    </button>
  );
}

function DayInput({ label, value, onChange }) {
  return (
    <label className="flex items-center gap-3 text-sm text-text-muted">
      <span className="w-16 shrink-0">{label}</span>
      <input
        type="date"
        value={value}
        max={today()}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 min-w-0 flex-1 rounded-xl border border-border-strong bg-surface-3 px-3 text-sm text-white outline-none focus:border-brand-light"
      />
    </label>
  );
}

// A movie or an episode is watched on one day.
function DayForm({ busy, onSave }) {
  const [day, setDay] = useState(today);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ finishedAt: day || undefined });
        setDay(today());
      }}
      className="space-y-2"
    >
      <p className={HEADING}>Log another watch</p>
      <div className="flex gap-2">
        <input
          type="date"
          value={day}
          max={today()}
          onChange={(e) => setDay(e.target.value)}
          aria-label="Watched on"
          className="h-10 min-w-0 flex-1 rounded-xl border border-border-strong bg-surface-3 px-3 text-sm text-white outline-none focus:border-brand-light"
        />
        <Button type="submit" size="md" variant="success" loading={busy}>Log</Button>
      </div>
    </form>
  );
}

// A show or a season can take a while: a start day, a finish day or both.
function RangeForm({ busy, onSave, isFirst }) {
  const [startedAt, setStartedAt] = useState(today);
  const [finishedAt, setFinishedAt] = useState("");
  const problem = rangeProblem(startedAt, finishedAt, today());
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!problem) onSave({ startedAt, finishedAt });
      }}
      className="space-y-2"
    >
      <p className={HEADING}>{isFirst ? "Log a watch" : "Log another watch"}</p>
      <DayInput label="Started" value={startedAt} onChange={setStartedAt} />
      <DayInput label="Finished" value={finishedAt} onChange={setFinishedAt} />
      <p className="text-[11px] text-text-faint">{problem ?? "Leave Finished empty if you are still watching."}</p>
      <Button type="submit" size="md" variant="success" loading={busy} disabled={Boolean(problem)} className="w-full">
        {finishedAt ? "Log watch" : "Start watching"}
      </Button>
    </form>
  );
}

function RemoveButton({ label, onClick, busy }) {
  return (
    <IconButton label={label} size="sm" onClick={onClick} disabled={busy} className="-mr-2 h-8 w-8 text-text-faint hover:text-red-300">
      <TrashIcon size={15} />
    </IconButton>
  );
}

// The watch you are in the middle of, waiting for its finish day.
function FinishForm({ entry, busy, onFinish, onRemove }) {
  const [day, setDay] = useState(today);
  const problem = rangeProblem(entry.started_at, day, today());
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (day && !problem) onFinish(entry.id, day);
      }}
      className="space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-text">Watching since {fmtDate(entry.started_at)}</p>
        <RemoveButton label="Stop tracking this watch" onClick={() => onRemove(entry.id)} busy={busy} />
      </div>
      <DayInput label="Finished" value={day} onChange={setDay} />
      {day && problem && <p className="text-[11px] text-text-faint">{problem}</p>}
      <Button type="submit" size="md" variant="success" loading={busy} disabled={!day || Boolean(problem)} className="w-full">Finish</Button>
    </form>
  );
}

function History({ mediaType, entries, fromParts, busy, onRemove }) {
  if (entries.length === 0 && !fromParts) return null;
  return (
    <div>
      <p className={`mb-1 ${HEADING}`}>History</p>
      <ul className="divide-y divide-border/40">
        {entries.map((entry) => (
          <li key={entry.id} className="flex min-h-10 items-center justify-between gap-2 text-sm text-text">
            <span>{fmtRange(entry.started_at, entry.watched_at)}</span>
            <RemoveButton label="Remove this watch" onClick={() => onRemove(entry.id)} busy={busy} />
          </li>
        ))}
        {fromParts && (
          <li className="py-2 text-sm text-text">
            <span className="block">{fmtRange(fromParts.from, fromParts.to)}</span>
            <span className="block text-[11px] text-text-faint">Every {PARTS[mediaType]} is logged.</span>
          </li>
        )}
      </ul>
      {entries.length > 0 && !fromParts && <p className="mt-2 text-[11px] text-text-faint">Removing every entry marks this as unwatched again.</p>}
    </div>
  );
}

// What the button says for each state of the diary.
function chipFor({ isWatched, unfinished, count, newEpisodes }) {
  if (unfinished) return { icon: EyeIcon, label: "Watching", sublabel: `since ${fmtMonthDay(unfinished.started_at)}` };
  if (newEpisodes > 0) return { icon: CheckIcon, tone: "warning", label: "Watched", sublabel: `${newEpisodes} new episode${newEpisodes === 1 ? "" : "s"}` };
  if (!isWatched) return { icon: EyeIcon, label: "Log watch" };
  return { icon: CheckIcon, tone: "success", label: count > 1 ? `Watched ${count}×` : "Watched", sublabel: "tap for diary" };
}

// The watch diary control (MediaActionPanel). `log` comes from useWatchLog.
// An unwatched movie or episode logs today in one tap; everything else opens the
// diary, a popover on a computer and a bottom sheet on a phone. `impliedWatched`
// stands in only while the diary is still loading. `newEpisodes` counts those out
// since you were up to date on a show or season. A title that is not out takes no
// watch, though one logged by mistake can still be removed.
function WatchedPanel({ log, impliedWatched, newEpisodes, isUnreleased, onAuthPrompt, session }) {
  const isPhone = useIsPhone();
  const [open, setOpen] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const chipRef = useRef(null);

  const { mediaType, entries, unfinished, fromParts, loading, busy } = log;
  const isRange = mediaType === "show" || mediaType === "season";
  const isWatched = loading ? Boolean(impliedWatched) : entries.length > 0 || Boolean(fromParts);
  const isOneTap = !isRange && !isWatched && !isUnreleased;

  const save = async (request) => {
    if (!session) { onAuthPrompt?.(); return; }
    const { error } = await request();
    setHasFailed(Boolean(error));
    if (!error && !isPhone) setOpen(false);
  };
  const logWatch = (days) => save(() => log.logWatch(days));
  const remove = (id) => save(() => log.removeEntry(id));

  const chip = chipFor({ isWatched, unfinished, count: entries.length, newEpisodes });
  const press = () => {
    if (!session) { onAuthPrompt?.(); return; }
    if (isOneTap) logWatch();
    else setOpen((v) => !v);
  };

  if (isUnreleased && entries.length === 0 && !unfinished) return <ActionChip icon={EyeIcon} label="Not out yet" disabled />;

  const body = (
    <div className="space-y-4">
      {isUnreleased ? (
        <p className="text-sm text-text-muted">This is not out yet, so nothing can be added. Remove what was logged by mistake.</p>
      ) : unfinished ? (
        <FinishForm entry={unfinished} busy={busy} onFinish={(id, day) => save(() => log.finishWatch(id, day))} onRemove={remove} />
      ) : isRange ? (
        <RangeForm busy={busy} onSave={logWatch} isFirst={!isWatched} />
      ) : (
        <DayForm busy={busy} onSave={logWatch} />
      )}
      {!unfinished && !isUnreleased && <UndatedButton entries={entries} busy={busy} onSave={logWatch} />}
      {hasFailed && <p role="alert" className="text-xs text-red-300">That did not save. Try again.</p>}
      <History mediaType={mediaType} entries={isUnreleased && unfinished ? [unfinished, ...entries] : entries} fromParts={fromParts} busy={busy} onRemove={remove} />
    </div>
  );

  const title = isRange && !isWatched ? "Watch diary" : "Rewatch diary";

  return (
    <>
      <ActionChip
        ref={chipRef}
        {...chip}
        onClick={press}
        disabled={isOneTap && busy}
        loading={isOneTap && busy}
        aria-haspopup={isOneTap ? undefined : "dialog"}
        aria-expanded={isOneTap ? undefined : open}
      />
      {isOneTap ? null : isPhone ? (
        <Sheet open={open} onClose={() => setOpen(false)} title={title}>{body}</Sheet>
      ) : (
        <Popover open={open} anchorRef={chipRef} onClose={() => setOpen(false)} align="start" width={300} className="p-4" aria-label={title}>
          {body}
        </Popover>
      )}
    </>
  );
}

// A movie or episode logs today in one tap, so its diary is not open yet when you
// want to say you saw it long ago. This line under the buttons does that.
export function UndatedPrompt({ log, session }) {
  const [hasFailed, setHasFailed] = useState(false);
  const { mediaType, entries, loading, busy } = log;
  const isOneTapTitle = mediaType === "movie" || mediaType === "episode";
  if (!session || loading || !isOneTapTitle || entries.length > 0) return null;

  const save = async (days) => setHasFailed(Boolean((await log.logWatch(days)).error));
  return (
    <p className="mt-2 text-xs text-text-muted">
      Seen it before? <UndatedButton entries={entries} busy={busy} onSave={save} />
      {hasFailed && <span role="alert" className="block text-red-300">That did not save. Try again.</span>}
    </p>
  );
}

export default WatchedPanel;
