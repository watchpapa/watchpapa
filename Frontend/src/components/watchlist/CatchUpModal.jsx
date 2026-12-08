import { useState } from "react";
import Modal from "../ui/Modal.jsx";
import Button from "../ui/Button.jsx";
import Select from "../ui/Select.jsx";
import ErrorNote from "../ui/ErrorNote.jsx";
import { useSeason } from "../../features/content/hooks/useContent.js";
import { logCatchUp, removeWatches } from "../../features/watchlist/lib/watchLog.js";
import { catchUp } from "../../lib/watchProgress.js";

const counted = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;

// "5 seasons and 2 episodes"
function describe(targets) {
  const seasons = targets.filter((target) => target.mediaType === "season").length;
  const episodes = targets.length - seasons;
  return [seasons && counted(seasons, "season"), episodes && counted(episodes, "episode")].filter(Boolean).join(" and ");
}

function Field({ label, ...select }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-text-muted">{label}</span>
      <Select full size="lg" {...select} />
    </label>
  );
}

// For a show you are well into: say how far, and everything up to there is
// logged without dates. `progress` is what useShowProgress gives.
export default function CatchUpModal({ show, progress, session, onClose }) {
  const seasons = (show.seasons ?? []).filter((season) => season.season_number > 0 && progress.bySeason.get(season.season_number)?.total > 0);
  const firstUnseen = seasons.find((season) => progress.bySeason.get(season.season_number).watched < progress.bySeason.get(season.season_number).total);
  const [seasonNumber, setSeasonNumber] = useState((firstUnseen ?? seasons[0])?.season_number);
  const [episodeNumber, setEpisodeNumber] = useState(null); // null: not chosen yet
  const [saved, setSaved] = useState(null); // { ids, summary } once marked
  const [isBusy, setBusy] = useState(false);
  const [hasFailed, setFailed] = useState(false);
  const { data, loading, error } = useSeason(show.tmdb_id, seasonNumber);

  const episodes = (data?.episodes ?? []).filter((episode) => !episode.air_date || episode.air_date <= progress.today);
  const chosen = episodes.find((episode) => episode.episode_number === episodeNumber) ?? episodes[0];
  const targets =
    chosen && data.season_number === seasonNumber
      ? catchUp({
          showId: show.tmdb_id,
          seasons: show.seasons,
          episodeDays: progress.episodeDays,
          episodes,
          upTo: { seasonNumber, episodeNumber: chosen.episode_number },
          watches: progress.watches,
          ratings: progress.ratings,
          today: progress.today,
        })
      : [];

  async function run(write) {
    setBusy(true);
    setFailed(false);
    try {
      await write();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const mark = () =>
    run(async () => {
      const ids = await logCatchUp(session.user.id, show.tmdb_id, show.seasons, targets);
      setSaved({ ids, summary: describe(targets) });
    });

  const undo = () =>
    run(async () => {
      await removeWatches(show.tmdb_id, saved.ids);
      setSaved(null);
    });

  return (
    <Modal open onClose={onClose} title="Mark where you are up to" size="sm">
      <div className="space-y-4">
        {saved ? (
          <>
            <p role="status" className="text-text">
              Marked {saved.summary} as watched.
            </p>
            <div className="flex gap-2">
              <Button full onClick={onClose}>
                Done
              </Button>
              <Button variant="outline" full loading={isBusy} onClick={undo}>
                Undo
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-text-muted">Choose the last episode you have watched. Everything up to and including it is marked.</p>
            <Field
              label="Season"
              value={seasonNumber}
              onChange={(value) => {
                setSeasonNumber(Number(value));
                setEpisodeNumber(null);
              }}
              options={seasons.map((season) => ({ value: season.season_number, label: season.name }))}
            />
            <Field
              label="Last episode watched"
              value={chosen?.episode_number}
              disabled={loading || episodes.length === 0}
              onChange={(value) => setEpisodeNumber(Number(value))}
              options={episodes.map((episode) => ({ value: episode.episode_number, label: `${episode.episode_number}. ${episode.name}` }))}
            />
            <p className="text-sm text-text-muted">
              {loading || !chosen
                ? "Reading the episodes…"
                : targets.length > 0
                  ? `Marks ${describe(targets)} as watched, without dates.`
                  : "You have already marked this far."}
            </p>
            <Button full loading={isBusy} disabled={targets.length === 0} onClick={mark}>
              Mark as watched
            </Button>
          </>
        )}
        {error && <ErrorNote inline>The episodes could not be loaded.</ErrorNote>}
        {hasFailed && <ErrorNote inline>That did not save. Try again.</ErrorNote>}
      </div>
    </Modal>
  );
}
