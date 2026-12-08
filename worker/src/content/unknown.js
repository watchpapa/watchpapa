import { TmdbNotFound } from "../tmdb/client.js";

// A title TMDB no longer has is not an error in a list of many.
export const orNullWhenUnknown = (request) =>
  request.catch((error) => {
    if (error instanceof TmdbNotFound) {
      return null;
    }
    throw error;
  });
