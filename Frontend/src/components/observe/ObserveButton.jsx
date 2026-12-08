import { useState } from "react";
import { useObserve } from "../../features/observe/hooks/useObserve.js";

// Primary observe/unobserve control for a target profile.
// Handles public (instant) and private (request -> pending) accounts.
export function ObserveButton({ targetId, targetIsPrivate, session, onChange, onAuthPrompt }) {
  const { status, isBlocked, loading, busy, observe, unobserve } = useObserve(targetId, session);
  const [hover, setHover] = useState(false);

  if (loading || isBlocked || !targetId) return null;

  const handle = async () => {
    if (!session) { onAuthPrompt?.(); return; }
    if (status === "accepted" || status === "pending") {
      await unobserve();
    } else {
      await observe();
    }
    onChange?.();
  };

  let label;
  let primary = false;
  if (status === "accepted") {
    label = hover ? "Unobserve" : "Observing";
  } else if (status === "pending") {
    label = hover ? "Cancel request" : "Requested";
  } else {
    label = targetIsPrivate ? "Request to observe" : "Observe";
    primary = true;
  }

  const base = "rounded-xl px-4 py-1.5 text-xs font-semibold transition disabled:opacity-50";
  const styles = primary
    ? "border border-border-hover bg-surface-4 text-white hover:bg-surface-4"
    : "border border-border bg-surface-3 text-text-muted hover:border-red-700 hover:text-white";

  return (
    <button
      onClick={handle}
      disabled={busy}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={`${base} ${styles}`}
    >
      {label}
    </button>
  );
}
