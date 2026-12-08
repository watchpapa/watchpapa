// node --test (npm test). What the delete button asks the backend to do.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { deleteAccount } from "../src/lib/accountDeletion.js";

// A Supabase client that records what it was asked, for the user "u1".
function fakeClient({ files = [], listError = null, removeError = null, rpcError = null } = {}) {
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
      return { error: rpcError };
    },
  };
}

// Contract: deleteAccount(client) removes every file in the user's folder of the
// avatars bucket, then closes the account. If a step fails it throws that error
// and does not go on.
describe("deleteAccount", () => {
  it("removes the uploaded photos before closing the account", async () => {
    const client = fakeClient({ files: ["1.jpg", "2.jpg"] });

    await deleteAccount(client);

    assert.deepEqual(client.calls, [
      ["list", "avatars", "u1"],
      ["remove", "avatars", ["u1/1.jpg", "u1/2.jpg"]],
      ["rpc", "delete_account"],
    ]);
  });

  it("asks to remove nothing when there is no photo", async () => {
    const client = fakeClient();

    await deleteAccount(client);

    assert.deepEqual(client.calls.map(([step]) => step), ["list", "rpc"]);
  });

  for (const [failing, options] of [
    ["listing the photos", { listError: new Error("no") }],
    ["removing the photos", { files: ["1.jpg"], removeError: new Error("no") }],
  ]) {
    it(`keeps the account when ${failing} fails`, async () => {
      const client = fakeClient(options);

      await assert.rejects(deleteAccount(client), /no/);

      assert.ok(client.calls.every(([step]) => step !== "rpc"));
    });
  }

  it("passes on why the account could not be closed", async () => {
    await assert.rejects(deleteAccount(fakeClient({ rpcError: new Error("refused") })), /refused/);
  });
});
