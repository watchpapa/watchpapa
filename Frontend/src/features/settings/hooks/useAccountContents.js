import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase.js";

const KINDS = [
  { label: "Ratings", tables: ["user_rating"] },
  { label: "Diary entries", tables: ["watch_log"] },
  { label: "Watchlists", tables: ["watchlist"] },
  { label: "Followed movies and shows", tables: ["user_followed_movies", "user_followed_shows"] },
];

async function countRows(table, userId) {
  const { count, error } = await supabase
    .from(table)
    .select("*", { count: "exact", head: true })
    .eq("profile_id", userId);
  if (error) throw error;
  return count;
}

async function countKind({ label, tables }, userId) {
  try {
    const counts = await Promise.all(tables.map((table) => countRows(table, userId)));
    return { label, count: counts.reduce((sum, count) => sum + count, 0) };
  } catch {
    // A count that cannot be read is shown as unknown rather than as nothing.
    return { label, count: null };
  }
}

// How much the account holds, so that deleting it is a decision about real numbers.
export function useAccountContents(userId) {
  const [contents, setContents] = useState(() => KINDS.map(({ label }) => ({ label, count: undefined })));

  useEffect(() => {
    if (!userId) return undefined;
    let isCurrent = true;
    Promise.all(KINDS.map((kind) => countKind(kind, userId))).then((next) => {
      if (isCurrent) setContents(next);
    });
    return () => { isCurrent = false; };
  }, [userId]);

  return contents;
}
