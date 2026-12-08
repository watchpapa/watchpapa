import { BAD_REQUEST } from "./httpStatus.js";

// A body that is not JSON counts as empty, so the route's own validation names
// what is missing.
export async function readJsonBody(c) {
  try {
    return await c.req.json();
  } catch {
    return {};
  }
}

// For a route that answers 400 itself rather than treating bad JSON as empty.
export const withJsonBody = (handle) => async (c) => {
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Bad JSON" }, BAD_REQUEST);
  }
  return handle(c, body);
};
