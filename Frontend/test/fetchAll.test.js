// node --test (npm test). Reading more rows than one request returns.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fetchAll } from "../src/lib/fetchAll.js";

// A query over `total` rows that counts its requests.
const table = (total, error = null) => {
  const requests = [];
  const query = () => ({
    range: async (from, to) => {
      requests.push([from, to]);
      if (error) return { data: null, error };
      const length = Math.max(0, Math.min(to + 1, total) - from);
      return { data: Array.from({ length }, (_, i) => from + i), error: null };
    },
  });
  return { query, requests };
};

// Contract: fetchAll(query) asks for pages of 1000 until one comes back short,
// and hands back every row with the error that stopped it, if one did.
describe("fetchAll", () => {
  for (const [total, pages] of [
    [0, 1],
    [999, 1],
    [1000, 2],
    [2500, 3],
  ]) {
    it(`reads ${total} rows in ${pages} requests`, async () => {
      const { query, requests } = table(total);

      const { rows } = await fetchAll(query);

      assert.deepEqual([rows.length, requests.length], [total, pages]);
    });
  }

  it("hands back the error of a refused request", async () => {
    const refusal = { message: "refused" };

    const result = await fetchAll(table(5, refusal).query);

    assert.deepEqual(result, { rows: [], error: refusal });
  });
});
