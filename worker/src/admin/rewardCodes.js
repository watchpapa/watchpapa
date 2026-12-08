import * as repo from "./rewardCodeRepo.js";
import { randomCode, randomCodes } from "./rewardCodeRules.js";

async function insertUnderFreeCode(sql, code, limits) {
  let row = await repo.insertCode(sql, { code, ...limits });
  while (!row) {
    row = await repo.insertCode(sql, { code: randomCode(), ...limits });
  }
  return row;
}

// All or nothing.
export function generateCodes(sql, { count, limits }) {
  return sql.begin(async (tx) => {
    const rows = [];
    for (const code of randomCodes(count)) {
      rows.push(await insertUnderFreeCode(tx, code, limits));
    }
    return rows;
  });
}

// Returns the claimed codes that stop a delete; an empty list means it is done.
export async function applyBulkAction(sql, { action, ids }) {
  if (action !== "delete") {
    await repo.setActiveMany(sql, ids, action === "enable");
    return [];
  }
  const claimed = await repo.findClaimedCodes(sql, ids);
  if (claimed.length === 0) {
    await repo.deleteMany(sql, ids);
  }
  return claimed;
}
