// How many titles each plan may follow. The database enforces the same numbers.
export const FOLLOW_LIMITS = {
  free: { type: "separate", shows: 3, movies: 1 },
  premium: { type: "combined", total: 10 },
  pro: { type: "separate", shows: 100, movies: 100 },
  pro_plus: { type: "separate", shows: 100, movies: 100 },
  god: { type: "unlimited" },
};

// "1 of 100 shows" and the like, in the words of the plan's limit.
export function followUsage(limits, showCount, movieCount) {
  if (limits.type === "combined") return [`${showCount + movieCount} of ${limits.total} follows used`];
  if (limits.type === "unlimited") return [`${showCount} shows`, `${movieCount} movies`];
  return [`${showCount} of ${limits.shows} shows`, `${movieCount} of ${limits.movies} movies`];
}
