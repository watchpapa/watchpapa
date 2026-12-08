import { BAD_REQUEST } from "./httpStatus.js";

const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 100;

// A search of one letter finds everything, so it is answered with an empty page.
const EMPTY_PAGE = Object.freeze({ results: [], page: 1, total_pages: 1 });

// Runs handle(c, query) for a ?q= worth searching for.
export const withSearchQuery = (handle) => async (c) => {
  const query = (c.req.query("q") ?? "").trim();
  if (query.length < MIN_QUERY_LENGTH) {
    return c.json(EMPTY_PAGE);
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return c.json({ error: "Query too long" }, BAD_REQUEST);
  }
  return handle(c, query);
};
