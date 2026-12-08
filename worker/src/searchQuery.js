const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 100;

// A search of one letter finds everything, so it is answered with an empty page.
export const EMPTY_PAGE = Object.freeze({
  results: [],
  page: 1,
  total_pages: 1,
});

// ?q= : { query } to search for, or { isTooShort } / { isTooLong }.
export function readSearchQuery(c) {
  const query = (c.req.query("q") ?? "").trim();
  return {
    query,
    isTooShort: query.length < MIN_QUERY_LENGTH,
    isTooLong: query.length > MAX_QUERY_LENGTH,
  };
}
