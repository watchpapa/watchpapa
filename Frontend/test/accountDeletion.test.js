// node --test (npm test). What the delete button asks the backend to do.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  deleteAccount,
  isOtherAccount,
  rememberDeletion,
  wasJustDeleted,
  signInAgainWith,
  signInMethods,
} from "../src/lib/accountDeletion.js";

// A Supabase client that records what it was asked, for the user "u1".
function fakeClient({ files = [], listError = null, removeError = null, rpcError = null, isFresh = true } = {}) {
  const calls = [];
  return {
    calls,
    auth: { getSession: async () => ({ data: { session: { user: { id: "u1" } } } }) },
    storage: {
      from: (bucket) => ({
        list: async (folder) => {
          calls.push(["list", bucket, folder]);
          return { data: listError ? null : files.map((name) => ({ name })), error: listError };
        },
        remove: async (paths) => {
          calls.push(["remove", bucket, paths]);
          return { error: removeError };
        },
      }),
    },
    rpc: async (name) => {
      calls.push(["rpc", name]);
      if (name === "signed_in_recently") return { data: isFresh, error: null };
      return { error: rpcError };
    },
  };
}

// Contract: deleteAccount(client) first asks whether the sign-in is recent enough;
// if not it throws "Sign in again" and touches nothing. Then it removes every file
// in the user's folder of the avatars bucket and closes the account. If a step
// fails it throws that error and does not go on.
describe("deleteAccount", () => {
  it("removes the uploaded photos before closing the account", async () => {
    const client = fakeClient({ files: ["1.jpg", "2.jpg"] });

    await deleteAccount(client);

    assert.deepEqual(client.calls, [
      ["rpc", "signed_in_recently"],
      ["list", "avatars", "u1"],
      ["remove", "avatars", ["u1/1.jpg", "u1/2.jpg"]],
      ["rpc", "delete_account"],
    ]);
  });

  it("asks to remove nothing when there is no photo", async () => {
    const client = fakeClient();

    await deleteAccount(client);

    assert.deepEqual(client.calls.map(([step]) => step), ["rpc", "list", "rpc"]);
  });

  for (const [failing, options] of [
    ["listing the photos", { listError: new Error("no") }],
    ["removing the photos", { files: ["1.jpg"], removeError: new Error("no") }],
  ]) {
    it(`keeps the account when ${failing} fails`, async () => {
      const client = fakeClient(options);

      await assert.rejects(deleteAccount(client), /no/);

      assert.ok(client.calls.every(([, name]) => name !== "delete_account"));
    });
  }

  it("keeps the photos when the sign-in is too old", async () => {
    const client = fakeClient({ files: ["1.jpg"], isFresh: false });

    await assert.rejects(deleteAccount(client), /Sign in again/);

    assert.deepEqual(client.calls, [["rpc", "signed_in_recently"]]);
  });

  it("passes on why the account could not be closed", async () => {
    await assert.rejects(deleteAccount(fakeClient({ rpcError: new Error("refused") })), /refused/);
  });
});

// Contract: signInMethods(user) says how this person can prove it is them: with a
// password (an "email" identity) and/or through the providers they have linked.
describe("signInMethods", () => {
  for (const [given, providers, expected] of [
    ["an email account", ["email"], { hasPassword: true, providers: [] }],
    ["a Google account", ["google"], { hasPassword: false, providers: ["google"] }],
    ["both", ["email", "google"], { hasPassword: true, providers: ["google"] }],
  ]) {
    it(`reads ${given}`, () => {
      assert.deepEqual(signInMethods({ app_metadata: { providers } }), expected);
    });
  }

  // Better to offer the password than nothing at all.
  it("falls back to the password when nothing is listed", () => {
    assert.deepEqual(signInMethods({}), { hasPassword: true, providers: [] });
  });
});

function fakeStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

// Contract: signInAgainWith(client, options) remembers who asked, then sends them to
// the provider with their own address preselected, to come back to `redirectTo`.
// isOtherAccount(storage, userId) is true if somebody else came back.
describe("signing in again with a provider", () => {
  const user = { id: "u1", email: "me@example.com" };

  async function started() {
    const asked = [];
    const client = { auth: { signInWithOAuth: async (request) => (asked.push(request), { error: null }) } };
    const storage = fakeStorage();
    await signInAgainWith(client, { provider: "google", user, redirectTo: "https://x.test/back", storage });
    return { asked, storage };
  }

  it("asks the provider for the same address", async () => {
    const { asked } = await started();

    assert.deepEqual(asked, [
      {
        provider: "google",
        options: {
          redirectTo: "https://x.test/back",
          queryParams: { prompt: "select_account", login_hint: "me@example.com" },
        },
      },
    ]);
  });

  it("accepts the same account coming back", async () => {
    const { storage } = await started();

    assert.equal(isOtherAccount(storage, "u1"), false);
  });

  it("notices another account coming back", async () => {
    const { storage } = await started();

    assert.equal(isOtherAccount(storage, "u2"), true);
  });

  it("has nothing to compare before anybody asked", () => {
    assert.equal(isOtherAccount(fakeStorage(), "u1"), false);
  });

  it("passes on why the provider could not be reached", async () => {
    const client = { auth: { signInWithOAuth: async () => ({ error: new Error("offline") }) } };

    await assert.rejects(
      signInAgainWith(client, { provider: "google", user, redirectTo: "/", storage: fakeStorage() }),
      /offline/,
    );
  });
});

// Contract: signing out redraws the whole app, so the goodbye is remembered outside it.
describe("remembering a deletion", () => {
  it("knows nothing at first", () => {
    assert.equal(wasJustDeleted(fakeStorage()), false);
  });

  it("knows after the account is deleted", () => {
    const storage = fakeStorage();

    rememberDeletion(storage);

    assert.equal(wasJustDeleted(storage), true);
  });
});
