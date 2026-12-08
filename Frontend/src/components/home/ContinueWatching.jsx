import { useRef } from "react";
import { Link } from "react-router-dom";
import SectionTitle from "../ui/SectionTitle.jsx";
import ScrollStrip from "../ui/ScrollStrip.jsx";
import NextEpisodeCard, { LastAction } from "./NextEpisodeCard.jsx";
import { useRowScrollRestore } from "../../hooks/index.js";

const SLOT_CLASS = "w-60 shrink-0 snap-start sm:w-68 lg:w-75";
// Middle of the 16:9 still at the lg width above, below the strip's top padding.
const ARROW_TOP_CLASS = "top-[calc(0.5rem+84px)]";

// The shows you are part way through, each with its next episode.
function ContinueWatching({ title, cards, busyShowId, lastAction, markWatched, stopWatching, undo }) {
  const scrollRef = useRef(null);
  useRowScrollRestore(scrollRef, "continueWatching", cards.length > 0);
  if (cards.length === 0 && !lastAction) return null;

  return (
    <section className="group/row">
      <SectionTitle size="lg" action={<Link to="/new-episodes" className="text-sm font-semibold text-text-muted underline-offset-4 hover:text-white hover:underline">All new episodes</Link>}>
        {title}
      </SectionTitle>
      <ScrollStrip scrollRef={scrollRef} itemCount={cards.length} arrowTopClass={ARROW_TOP_CLASS}>
        {cards.map((card) => (
          <NextEpisodeCard key={card.showId} card={card} isBusy={busyShowId === card.showId} onWatched={markWatched} onStop={stopWatching} className={SLOT_CLASS} />
        ))}
      </ScrollStrip>
      <div className="text-sm text-text-muted" aria-live="polite">
        <LastAction action={lastAction} onUndo={undo} />
      </div>
    </section>
  );
}

export default ContinueWatching;
