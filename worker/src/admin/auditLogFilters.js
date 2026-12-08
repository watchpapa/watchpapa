import { ACTION_SET, SOURCES } from "../auditActions.js";
import { isUuid } from "../uuid.js";

// Supabase Auth's own event names (auth.audit_log_entries.payload->>'action').
export const AUTH_ACTIONS = [
  "login",
  "logout",
  "user_signedup",
  "user_confirmation_requested",
  "user_repeated_signup",
  "user_recovery_requested",
  "user_updated_password",
  "user_modified",
  "user_deleted",
  "token_refreshed",
  "token_revoked",
];

// A shorter text would match nearly everything.
const MIN_TEXT_LENGTH = 2;

const trimmed = (value) => (value ?? "").trim();
const searchText = (value) => {
  const text = trimmed(value);
  return text.length >= MIN_TEXT_LENGTH ? text : null;
};

const sharedFilters = (query) => ({
  action: query.action || null,
  email: searchText(query.email),
  from: query.from || null,
  to: query.to || null,
});

// Checked in this order; the first value that does not pass gives the message.
const EVENT_CHECKS = [
  [
    "action",
    (action) => ACTION_SET.has(action),
    (action) => `Unknown action "${action}"`,
  ],
  [
    "source",
    (source) => SOURCES.includes(source),
    (source) => `Unknown source "${source}"`,
  ],
  ["userId", isUuid, () => "user_id must be a UUID"],
  ["targetUserId", isUuid, () => "target_user_id must be a UUID"],
];

function findEventProblem(filters) {
  const failed = EVENT_CHECKS.find(
    ([name, isValid]) => filters[name] && !isValid(filters[name]),
  );
  return failed ? failed[2](filters[failed[0]]) : null;
}

// Each returns { error } or { filters }, where a filter not asked for is null.
export function parseEventFilters(query) {
  const filters = {
    ...sharedFilters(query),
    userId: trimmed(query.user_id) || null,
    targetUserId: trimmed(query.target_user_id) || null,
    path: searchText(query.path),
    source: query.source || null,
  };
  const error = findEventProblem(filters);
  return error ? { error } : { filters };
}

export function parseAuthFilters(query) {
  const filters = sharedFilters(query);
  const { action } = filters;
  return action && !AUTH_ACTIONS.includes(action)
    ? { error: `Unknown auth action "${action}"` }
    : { filters };
}
