import { useState } from "react";
import AuthPromptModal from "../AuthPromptModal.jsx";
import { CheckIcon, PlusIcon } from "../icons/index.jsx";
import { cn } from "../../lib/cn.js";

// The follow control on posters and release lists: one small square. A new
// follow that is blocked (released, ended) offers no button at all.
function QuickFollow({ title, isFollowing = false, onToggle, isAuthenticated, blockedLabel = null, className }) {
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);

  if (!onToggle || (!isFollowing && blockedLabel)) return null;

  const handleClick = (event) => {
    event.preventDefault();
    if (isAuthenticated) onToggle();
    else setShowAuthPrompt(true);
  };
  const label = `${isFollowing ? "Unfollow" : "Follow"} ${title}`;

  return (
    <>
      {showAuthPrompt && <AuthPromptModal onClose={() => setShowAuthPrompt(false)} />}
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={isFollowing}
        aria-label={label}
        title={label}
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors",
          isFollowing
            ? "border-ink bg-ink text-on-ink hover:border-red-600 hover:bg-red-600 hover:text-white"
            : "border-border-hover bg-bg/85 text-white hover:border-ink hover:bg-bg",
          className,
        )}
      >
        {isFollowing ? <CheckIcon size={16} strokeWidth={3} /> : <PlusIcon size={16} strokeWidth={2.5} />}
      </button>
    </>
  );
}

export default QuickFollow;
