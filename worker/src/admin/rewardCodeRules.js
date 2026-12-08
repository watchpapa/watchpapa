import { DURATION_ERROR, PAID_TIER_ERROR, PAID_TIERS } from "../plans.js";

const CODE_PATTERN = /^[A-Z0-9]{2,32}$/;
const RANDOM_BYTES = 6;
const MAX_GENERATED_LENGTH = 8;
const MAX_GENERATED_AT_ONCE = 1000;
const MAX_BULK = 500;
const BULK_ACTIONS = ["enable", "disable", "delete"];

export function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(RANDOM_BYTES));
  return btoa(String.fromCharCode(...bytes))
    .replace(/[+/=]/g, "")
    .toUpperCase()
    .slice(0, MAX_GENERATED_LENGTH);
}

export function randomCodes(count) {
  const codes = new Set();
  while (codes.size < count) {
    codes.add(randomCode());
  }
  return codes;
}

const isGiven = (value) => (value ?? null) !== null;
const isCount = (value) => Number.parseInt(value, 10) >= 1;

function findExpiryProblem(expiresAt, { now, allowPastExpiry }) {
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) {
    return "expiresAt must be a valid date or null";
  }
  return !allowPastExpiry && date <= now
    ? "expiresAt must be a valid future date or null"
    : null;
}

// The plan and the optional limits of a code. Returns a message or null.
export function findCodeProblem(code, rules) {
  const { tier, durationDays, maxUses, expiresAt } = code;
  if (!PAID_TIERS.has(tier)) {
    return PAID_TIER_ERROR;
  }
  if (isGiven(durationDays) && !isCount(durationDays)) {
    return DURATION_ERROR;
  }
  if (isGiven(maxUses) && !isCount(maxUses)) {
    return "maxUses must be a positive integer or null";
  }
  return isGiven(expiresAt) ? findExpiryProblem(expiresAt, rules) : null;
}

export function findCountProblem(count) {
  const wanted = Number.parseInt(count, 10);
  return wanted >= 1 && wanted <= MAX_GENERATED_AT_ONCE
    ? null
    : `count must be an integer between 1 and ${MAX_GENERATED_AT_ONCE}`;
}

// A hand-typed code, upper-cased, or null when it cannot be one.
export function normalizeCode(code) {
  if (typeof code !== "string") {
    return null;
  }
  const normalized = code.trim().toUpperCase();
  return CODE_PATTERN.test(normalized) ? normalized : null;
}

// Returns { error } or { action, ids } with numeric ids.
export function parseBulkRequest({ action, ids }) {
  if (!BULK_ACTIONS.includes(action)) {
    return { error: "action must be enable, disable, or delete" };
  }
  if (!Array.isArray(ids) || ids.length === 0) {
    return { error: "ids must be a non-empty array" };
  }
  const numbers = ids.map((id) => Number.parseInt(id, 10));
  if (!numbers.every((id) => id > 0)) {
    return { error: "All ids must be positive integers" };
  }
  return numbers.length > MAX_BULK
    ? { error: `Cannot act on more than ${MAX_BULK} codes at once` }
    : { action, ids: numbers };
}
