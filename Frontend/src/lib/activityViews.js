// The ways to narrow a list of activity.
export const ACTIVITY_VIEWS = {
  all: { label: "All", keeps: () => true, empty: "Nothing rated or watched yet." },
  rated: { label: "Rated", keeps: (entry) => entry.value != null, empty: "No ratings yet." },
  watched: { label: "Watched", keeps: (entry) => entry.watchCount > 0, empty: "Nothing watched yet." },
};

export const ACTIVITY_VIEW_TABS = Object.entries(ACTIVITY_VIEWS).map(([value, { label }]) => ({ value, label }));
