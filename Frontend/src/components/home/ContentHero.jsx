import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import AuthPromptModal from "../AuthPromptModal.jsx";
import FollowButton from "../detail/FollowButton.jsx";
import Button from "../ui/Button.jsx";
import { cn } from "../../lib/cn.js";
import { tmdbImg } from "../../lib/tmdbImage.js";

const ROTATE_MS = 8000;

// The first sentence is enough beside a headline; the title page has the rest.
const firstSentence = (text) => text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;

// The lead title: a still with its name and actions on it, with `aside` beside
// it on wide screens. The strip of posters swaps the title; it also rotates.
// A page with its own title passes `headingAs` so that it keeps one h1.
function ContentHero({ items = [], isAuthenticated, aside, headingAs: Heading = "h1" }) {
  const featured = items.slice(0, 6).filter((i) => i.posterPath);
  const [active, setActive] = useState(0);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const timerRef = useRef(null);

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (featured.length <= 1) return;
    timerRef.current = setInterval(() => {
      setActive((p) => (p + 1) % featured.length);
    }, ROTATE_MS);
  };

  useEffect(() => {
    startTimer();
    return () => timerRef.current && clearInterval(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [featured.length]);

  if (featured.length === 0) return null;

  const current = featured[Math.min(active, featured.length - 1)];
  const to = current.type === "movie" ? `/movies/${current.id}` : `/shows/${current.id}`;
  const still = current.backdropPath ? tmdbImg(current.backdropPath, "w1280") : tmdbImg(current.posterPath, "w780");

  const handleSelect = (i) => {
    setActive(i);
    startTimer();
  };

  // A released or ended title cannot be newly followed: say so in words, not with a dead button.
  const isFollowBlocked = !current.isFollowing && Boolean(current.followBlockedLabel);

  return (
    <section aria-label="Featured trending titles" className={cn("grid grid-cols-1 gap-8", aside && "lg:grid-cols-[minmax(0,1fr)_340px]")}>
      <article className="relative h-80 min-w-0 overflow-hidden rounded-md bg-surface-3 sm:h-96 lg:h-[460px] 3xl:h-[540px]">
        <Link to={to} tabIndex={-1} aria-hidden className="absolute inset-0">
          <img key={current.id} src={still} alt="" fetchPriority="high" className="h-full w-full object-cover object-[center_25%] motion-safe:animate-fade-in" />
          <span className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 via-40% to-transparent to-75%" />
        </Link>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 p-4 sm:p-6">
          <div className="pointer-events-auto min-w-0">
            <Heading className="line-clamp-2 break-words pb-1 text-3xl font-black leading-[1.05] tracking-tight text-white sm:text-5xl">
              {current.title}
            </Heading>
            <p className="mt-2 flex flex-wrap gap-x-4 text-sm text-text">
              <span>Trending now</span>
              {!current.hideType && <span>{current.type === "movie" ? "Movie" : "Show"}</span>}
              {current.releaseLabel && <span>{current.releaseLabel}</span>}
              {isFollowBlocked && <span>{current.followBlockedLabel}</span>}
            </p>
            {current.overview && (
              <p className="mt-2 line-clamp-2 hidden max-w-[62ch] text-base text-text sm:block">{firstSentence(current.overview)}</p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button to={to}>View details</Button>
              {current.onFollowToggle && !isFollowBlocked && (
                <FollowButton
                  isFollowing={current.isFollowing}
                  onToggle={isAuthenticated ? current.onFollowToggle : () => setShowAuthPrompt(true)}
                />
              )}
            </div>
          </div>
          {featured.length > 1 && (
            <div className="pointer-events-auto hidden shrink-0 gap-2 md:flex">
              {featured.map((it, i) => (
                <button
                  key={`${it.type}-${it.id}`}
                  type="button"
                  onClick={() => handleSelect(i)}
                  aria-label={`Feature ${it.title}`}
                  aria-current={i === active}
                  className={cn(
                    "h-[72px] w-12 shrink-0 overflow-hidden rounded-sm border-b-4 transition-opacity",
                    i === active ? "border-ink" : "border-transparent opacity-60 hover:opacity-100",
                  )}
                >
                  <img src={tmdbImg(it.posterPath, "w185")} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      </article>
      {/* The list takes the lead's height, however long it is, and scrolls inside it. */}
      {aside && <div className="relative hidden min-w-0 lg:block">{aside}</div>}
      {showAuthPrompt && <AuthPromptModal onClose={() => setShowAuthPrompt(false)} />}
    </section>
  );
}

export default ContentHero;
