// The two lists, as the address, the API and the diary each name them.
export const TOP_KINDS = {
  movies: { mediaType: "movie", noun: "movies", heading: "Top 100 movies", pathOf: (title) => `/movies/${title.id}` },
  shows: { mediaType: "show", noun: "shows", heading: "Top 100 shows", pathOf: (title) => `/shows/${title.id}` },
};

export const topApiPath = (kind) => `/api/content/top/${TOP_KINDS[kind].mediaType}`;
