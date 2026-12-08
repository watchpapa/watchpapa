const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

const numberOr = (text, fallback) => Number.parseInt(text, 10) || fallback;

// ?page=&limit=, clamped to what a list may answer.
export function readPaging(c) {
  const page = Math.max(1, numberOr(c.req.query("page"), 1));
  const wanted = numberOr(c.req.query("limit"), DEFAULT_PAGE_SIZE);
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, wanted));
  return { page, limit, offset: (page - 1) * limit };
}
