// How many titles each plan may follow. The database enforces the same numbers.
export const FOLLOW_LIMITS = {
  free: { type: "separate", shows: 3, movies: 1 },
  premium: { type: "combined", total: 10 },
  pro: { type: "separate", shows: 100, movies: 100 },
  pro_plus: { type: "separate", shows: 100, movies: 100 },
  god: { type: "unlimited" },
};
