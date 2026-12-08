const MAX_TITLE_LENGTH = 300;
const MAX_BODY_LENGTH = 100_000;

const trimmed = (value) => (value ?? "").trim();

function findProblem({ title, body }) {
  if (!title || !body) {
    return "Title and body are required";
  }
  if (title.length > MAX_TITLE_LENGTH) {
    return `Title must be ${MAX_TITLE_LENGTH} characters or fewer`;
  }
  return body.length > MAX_BODY_LENGTH ? "Body is too long" : null;
}

// Returns { error } or { announcement }.
export function parseAnnouncement(payload) {
  const announcement = {
    title: trimmed(payload?.title),
    body: trimmed(payload?.body),
    imageUrl: trimmed(payload?.image_url) || null,
  };
  const error = findProblem(announcement);
  return error ? { error } : { announcement };
}
