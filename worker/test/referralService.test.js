import { describe, it, expect } from "vitest";
import { OUTCOME, useReferralCode } from "../src/referral/service.js";

// Contract for useReferralCode({ repo, userId, code }) — decided 2026-11-21 (Phase 6):
// - it answers { outcome } with one of OUTCOME: OK, INVALID_FORMAT, NOT_FOUND, OWN_CODE, ALREADY_USED
// - the code is upper-cased first, then must be 6 to 12 letters or digits, else INVALID_FORMAT and the repo is not touched
// - the rules run in this order: format, unknown code, own code, already used; the first that applies wins
// - nothing is written unless every rule passes
// - on success it inserts { referrerId, referredId: userId }, and only then asks the repo to complete the referral of the user
// - the insert answers true (inserted) or false (the user already had a referral, because another request of the user got in between the check and the insert): false is ALREADY_USED too, and nothing is completed; added 2026-11-21 (Phase 6, the race fix)
// - an error from the repo is not caught here, it reaches the caller (the route's global handler answers 500)
// Test levels: this file checks the rules alone, with a fake repo and no HTTP. What the client is
// told for each outcome (status, message) and the login and rate limit are in referralRoutes.test.js.

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REFERRER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CODE = "ABC12345";

// A fake repo: plain functions, no database, and a list of the calls in the order they happened.
// referrerId is what the lookup finds (null = no such code), hasUsed is the "already used" answer,
// inserted is the answer of the insert (false = the user already had a referral).
function makeFakeRepo({
  referrerId = null,
  hasUsed = false,
  inserted = true,
} = {}) {
  const calls = [];
  const record = (name, result) => async (argument) => {
    calls.push({ name, argument });
    return result;
  };
  return {
    calls,
    findReferrerIdByCode: record("findReferrerIdByCode", referrerId),
    hasUsedCode: record("hasUsedCode", hasUsed),
    insertReferral: record("insertReferral", inserted),
    completeReferralIfDone: record("completeReferralIfDone"),
  };
}

function callNames(repo) {
  return repo.calls.map((call) => call.name);
}

describe("useReferralCode", () => {
  it.each([
    ["too short (5 characters)", "ABC12"],
    ["too long (13 characters)", "ABCDEFGHIJKLM"],
    ["not only letters and digits", "ABC-1234"],
  ])(
    "answers INVALID_FORMAT and does not touch the repo when the code is %s",
    async (_name, code) => {
      // given
      const repo = makeFakeRepo({ referrerId: REFERRER_ID });
      // when
      const result = await useReferralCode({ repo, userId: USER_ID, code });
      // then
      expect(result).toEqual({ outcome: OUTCOME.INVALID_FORMAT });
      expect(repo.calls).toEqual([]);
    },
  );

  it.each([
    ["the shortest allowed code (6 characters)", "ABC123"],
    ["the longest allowed code (12 characters)", "ABCDEFGHIJ12"],
  ])("accepts %s", async (_name, code) => {
    // given
    const repo = makeFakeRepo({ referrerId: REFERRER_ID });
    // when
    const result = await useReferralCode({ repo, userId: USER_ID, code });
    // then
    expect(result).toEqual({ outcome: OUTCOME.OK });
  });

  it("looks the code up in upper case", async () => {
    // given
    const repo = makeFakeRepo({ referrerId: REFERRER_ID });
    // when
    await useReferralCode({ repo, userId: USER_ID, code: "abc12345" });
    // then
    expect(repo.calls[0]).toEqual({
      name: "findReferrerIdByCode",
      argument: "ABC12345",
    });
  });

  it("answers NOT_FOUND when no profile has the code, and writes nothing", async () => {
    // given: the default fake finds no referrer
    const repo = makeFakeRepo();
    // when
    const result = await useReferralCode({ repo, userId: USER_ID, code: CODE });
    // then
    expect(result).toEqual({ outcome: OUTCOME.NOT_FOUND });
    expect(callNames(repo)).toEqual(["findReferrerIdByCode"]);
  });

  it("answers OWN_CODE when the code is the user's own, and writes nothing", async () => {
    // given
    const repo = makeFakeRepo({ referrerId: USER_ID });
    // when
    const result = await useReferralCode({ repo, userId: USER_ID, code: CODE });
    // then
    expect(result).toEqual({ outcome: OUTCOME.OWN_CODE });
    expect(callNames(repo)).toEqual(["findReferrerIdByCode"]);
  });

  it("answers ALREADY_USED when the user already used a code, and writes nothing", async () => {
    // given
    const repo = makeFakeRepo({ referrerId: REFERRER_ID, hasUsed: true });
    // when
    const result = await useReferralCode({ repo, userId: USER_ID, code: CODE });
    // then
    expect(result).toEqual({ outcome: OUTCOME.ALREADY_USED });
    expect(callNames(repo)).toEqual(["findReferrerIdByCode", "hasUsedCode"]);
  });

  it("answers OK and inserts the referral of the referrer and the user", async () => {
    // given
    const repo = makeFakeRepo({ referrerId: REFERRER_ID });
    // when
    const result = await useReferralCode({ repo, userId: USER_ID, code: CODE });
    // then
    expect(result).toEqual({ outcome: OUTCOME.OK });
    const insert = repo.calls.find((call) => call.name === "insertReferral");
    expect(insert.argument).toEqual({
      referrerId: REFERRER_ID,
      referredId: USER_ID,
    });
  });

  it("answers ALREADY_USED and does not complete when another request got in between", async () => {
    // given: the check found nothing, but the insert finds the user already has a referral
    const repo = makeFakeRepo({ referrerId: REFERRER_ID, inserted: false });
    // when
    const result = await useReferralCode({ repo, userId: USER_ID, code: CODE });
    // then
    expect(result).toEqual({ outcome: OUTCOME.ALREADY_USED });
    expect(callNames(repo)).toEqual([
      "findReferrerIdByCode",
      "hasUsedCode",
      "insertReferral",
    ]);
  });

  it("completes the referral of the user only after the insert", async () => {
    // given
    const repo = makeFakeRepo({ referrerId: REFERRER_ID });
    // when
    await useReferralCode({ repo, userId: USER_ID, code: CODE });
    // then: completing looks for the row the insert creates, so the order matters
    expect(callNames(repo)).toEqual([
      "findReferrerIdByCode",
      "hasUsedCode",
      "insertReferral",
      "completeReferralIfDone",
    ]);
    expect(repo.calls[3].argument).toBe(USER_ID);
  });

  it("checks for an unknown code before asking whether the user already used one", async () => {
    // given: both rules would apply, but a code that does not exist is the first answer
    const repo = makeFakeRepo({ referrerId: null, hasUsed: true });
    // when
    const result = await useReferralCode({ repo, userId: USER_ID, code: CODE });
    // then
    expect(result).toEqual({ outcome: OUTCOME.NOT_FOUND });
    expect(callNames(repo)).not.toContain("hasUsedCode");
  });

  it("checks for the user's own code before asking whether the user already used one", async () => {
    // given: both rules would apply, own code is the first answer
    const repo = makeFakeRepo({ referrerId: USER_ID, hasUsed: true });
    // when
    const result = await useReferralCode({ repo, userId: USER_ID, code: CODE });
    // then
    expect(result).toEqual({ outcome: OUTCOME.OWN_CODE });
    expect(callNames(repo)).not.toContain("hasUsedCode");
  });

  it("does not catch an error from the repo", async () => {
    // given: the database is down
    const repo = makeFakeRepo({ referrerId: REFERRER_ID });
    repo.findReferrerIdByCode = async () => {
      throw new Error("database is down");
    };
    // when / then
    await expect(
      useReferralCode({ repo, userId: USER_ID, code: CODE }),
    ).rejects.toThrow("database is down");
  });
});
