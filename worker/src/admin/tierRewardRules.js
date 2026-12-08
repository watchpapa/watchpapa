import {
  DURATION_ERROR,
  PAID_TIER_ERROR,
  PAID_TIERS,
  parseDurationDays,
} from "../plans.js";
import { isUuid } from "../uuid.js";

const MAX_MESSAGE_LENGTH = 280;
const MAX_SELECTED_USERS = 5000;

// A blank message is no message.
function parseMessage(value) {
  if ((value ?? "") === "") {
    return { message: null };
  }
  if (typeof value !== "string") {
    return { error: "message must be a string" };
  }
  const message = value.trim();
  if (message.length > MAX_MESSAGE_LENGTH) {
    return {
      error: `message must be ${MAX_MESSAGE_LENGTH} characters or fewer`,
    };
  }
  return { message: message || null };
}

function parseSelection(ids) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return {
      error: "userIds must be a non-empty array when target is 'selected'",
    };
  }
  const userIds = [
    ...new Set(ids.map((id) => String(id).trim().toLowerCase())),
  ];
  if (!userIds.every(isUuid)) {
    return { error: "userIds must all be UUIDs" };
  }
  if (userIds.length > MAX_SELECTED_USERS) {
    return {
      error: `cannot reward more than ${MAX_SELECTED_USERS} users at once`,
    };
  }
  return { userIds };
}

// "all" has no list of users; null stands for that.
function parseTarget({ target, userIds }) {
  if (target === "all") {
    return { userIds: null };
  }
  return target === "selected"
    ? parseSelection(userIds)
    : { error: "target must be 'all' or 'selected'" };
}

// Returns { error } or the normalized request.
export function validateIssueBody(body) {
  const request = body ?? {};
  if (!PAID_TIERS.has(request.tier)) {
    return { error: PAID_TIER_ERROR };
  }
  const days = parseDurationDays(request.durationDays);
  if (Number.isNaN(days)) {
    return { error: DURATION_ERROR };
  }
  const { error: messageError, message } = parseMessage(request.message);
  if (messageError) {
    return { error: messageError };
  }
  const { error, userIds } = parseTarget(request);
  const { tier, target } = request;
  return error ? { error } : { tier, days, message, target, userIds };
}
