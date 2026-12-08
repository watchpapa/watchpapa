import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase.js";
import Avatar from "../ui/Avatar.jsx";
import Button from "../ui/Button.jsx";
import { LockIcon } from "../icons/index.jsx";

// A single user row of UserList (search results, observer/observing lists).
// Uses the observe_status returned by the RPC so no per-row fetch is needed.
function UserResultRow({ user, session }) {
  const uid = session?.user?.id ?? null;
  const isSelf = uid && uid === user.id;
  const [status, setStatus] = useState(user.observe_status ?? null);
  const [busy, setBusy] = useState(false);
  const [hover, setHover] = useState(false);

  const toggle = async () => {
    if (!uid || isSelf || busy) return;
    setBusy(true);
    if (status === "accepted" || status === "pending") {
      const prev = status;
      setStatus(null);
      const { error } = await supabase
        .from("user_observe")
        .delete()
        .eq("observer_id", uid)
        .eq("observed_id", user.id);
      if (error) setStatus(prev);
    } else {
      const { data, error } = await supabase
        .from("user_observe")
        .insert({ observer_id: uid, observed_id: user.id })
        .select("status")
        .single();
      if (!error && data) setStatus(data.status);
    }
    setBusy(false);
  };

  let label;
  let primary = false;
  if (status === "accepted") label = hover ? "Unobserve" : "Observing";
  else if (status === "pending") label = hover ? "Cancel" : "Requested";
  else { label = user.is_private ? "Request" : "Observe"; primary = true; }

  return (
    <li className="flex min-w-0 items-center gap-3 border-b border-border py-3">
      <Link to={`/u/${user.username}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar
          username={user.username}
          avatarType={user.avatar_type}
          avatarPosterPath={user.avatar_poster_path}
          avatarUploadPath={user.avatar_upload_path}
          size="row"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="truncate font-bold text-white">{user.username}</p>
            {user.is_private && <LockIcon size={12} className="shrink-0 text-text-faint" role="img" aria-hidden={false} aria-label="Private account" />}
          </div>
          {user.bio && <p className="truncate text-sm text-text-muted">{user.bio}</p>}
        </div>
      </Link>

      {!isSelf && uid && (
        <Button
          size="sm"
          variant={primary ? "primary" : "outline"}
          className="w-24 shrink-0"
          onClick={toggle}
          disabled={busy}
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
        >
          {label}
        </Button>
      )}
    </li>
  );
}

// People as ruled rows, two beside each other where there is room.
export function UserList({ users, session }) {
  return (
    <ul className="grid gap-x-8 md:grid-cols-2">
      {users.map((user) => <UserResultRow key={user.id} user={user} session={session} />)}
    </ul>
  );
}
