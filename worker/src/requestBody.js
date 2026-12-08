// A body that is not JSON counts as empty, so the route's own validation names
// what is missing.
export async function readJsonBody(c) {
  try {
    return await c.req.json();
  } catch {
    return {};
  }
}
