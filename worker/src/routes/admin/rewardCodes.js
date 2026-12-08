import { Hono } from "hono";
import { withSql } from "../../db.js";
import { toCsv } from "../../lib/csv.js";
import { auditLog, setAudit } from "../../audit.js";
import { readJsonBody } from "../../requestBody.js";
import { readPaging } from "../../paging.js";
import * as repo from "../../admin/rewardCodeRepo.js";
import * as rules from "../../admin/rewardCodeRules.js";
import { applyBulkAction, generateCodes } from "../../admin/rewardCodes.js";
import {
  BAD_REQUEST,
  CONFLICT,
  CREATED,
  INTERNAL_SERVER_ERROR,
  NOT_FOUND,
} from "../../httpStatus.js";

export const rewardCodes = new Hono();

const CSV_COLUMNS = [
  "code",
  "tier",
  "duration_days",
  "max_uses",
  "current_uses",
  "expires_at",
  "is_active",
  "status",
  "created_at",
];

const reject = (c, error) => c.json({ error }, BAD_REQUEST);
const readPayload = async (c) => (await readJsonBody(c)) ?? {};
const statusFilter = (c) => c.req.query("status") ?? "all";
const newCodeRules = () => ({ now: new Date(), allowPastExpiry: false });

rewardCodes.get("/", (c) => {
  const { page, limit, offset } = readPaging(c);
  const filter = statusFilter(c);
  return withSql(c, async (sql) => {
    const [codes, [{ total } = {}]] = await Promise.all([
      repo.listCodes(sql, { filter, limit, offset }),
      repo.countCodes(sql, filter),
    ]);
    return c.json({ codes, total, page, limit });
  });
});

async function generate(c, count, limits) {
  try {
    const codes = await withSql(c, (sql) =>
      generateCodes(sql, { count, limits }),
    );
    setAudit(c, { extra: { generated: codes.length } });
    return c.json({ ok: true, codes });
  } catch (error) {
    console.error("generate reward codes failed:", error?.message);
    return c.json({ error: "Internal server error" }, INTERNAL_SERVER_ERROR);
  }
}

rewardCodes.post(
  "/generate",
  auditLog("reward_code_generated", [
    "count",
    "tier",
    "durationDays",
    "maxUses",
    "expiresAt",
  ]),
  async (c) => {
    const { count, ...limits } = await readPayload(c);
    const problem =
      rules.findCountProblem(count) ??
      rules.findCodeProblem(limits, newCodeRules());
    return problem
      ? reject(c, problem)
      : generate(c, Number.parseInt(count, 10), limits);
  },
);

rewardCodes.get("/export", (c) =>
  withSql(c, async (sql) => {
    const codes = await repo.exportCodes(sql, statusFilter(c));
    const lines = codes.map((code) =>
      CSV_COLUMNS.map((column) => code[column] ?? ""),
    );
    const date = new Date().toISOString().slice(0, "YYYY-MM-DD".length);
    return c.body(toCsv(CSV_COLUMNS, lines), {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="reward-codes-${date}.csv"`,
      },
    });
  }),
);

const claimedError = (codes) =>
  `Some codes have claims and cannot be deleted: ${codes.join(", ")}. Disable them instead.`;

rewardCodes.post(
  "/bulk",
  auditLog("reward_code_bulk", ["action"]),
  async (c) => {
    const { error, action, ids } = rules.parseBulkRequest(await readPayload(c));
    if (error) {
      return reject(c, error);
    }
    setAudit(c, { extra: { count: ids.length } });
    return withSql(c, async (sql) => {
      const claimed = await applyBulkAction(sql, { action, ids });
      return claimed.length > 0
        ? c.json({ error: claimedError(claimed) }, CONFLICT)
        : c.json({ ok: true, count: ids.length });
    });
  },
);

// The routes on one code: its id must be a positive number.
const withCodeId = (handle) => (c) => {
  const id = Number.parseInt(c.req.param("id"), 10);
  return id >= 1 ? handle(c, id) : reject(c, "Invalid code id");
};

const onExistingCode = (c, id, work) =>
  withSql(c, async (sql) =>
    (await repo.codeExists(sql, id))
      ? work(sql)
      : c.json({ error: "Code not found" }, NOT_FOUND),
  );

rewardCodes.get(
  "/:id/claims",
  withCodeId((c, id) =>
    onExistingCode(c, id, async (sql) =>
      c.json({ claims: await repo.listClaims(sql, id) }),
    ),
  ),
);

rewardCodes.post(
  "/",
  auditLog("reward_code_created", [
    "code",
    "tier",
    "durationDays",
    "maxUses",
    "expiresAt",
  ]),
  async (c) => {
    const { code, ...limits } = await readPayload(c);
    const normalized = rules.normalizeCode(code);
    if (!normalized) {
      return reject(c, "code must be 2–32 uppercase alphanumeric characters");
    }
    const problem = rules.findCodeProblem(limits, newCodeRules());
    if (problem) {
      return reject(c, problem);
    }
    return withSql(c, async (sql) => {
      if (await repo.isCodeTaken(sql, normalized)) {
        const error = "A code with that name already exists";
        return c.json({ error }, CONFLICT);
      }
      const row = await repo.insertCode(sql, { code: normalized, ...limits });
      return c.json({ ok: true, code: row }, CREATED);
    });
  },
);

rewardCodes.patch(
  "/:id",
  auditLog("reward_code_toggled", ["isActive"]),
  withCodeId(async (c, id) => {
    const { isActive } = await readPayload(c);
    if (typeof isActive !== "boolean") {
      return reject(c, "isActive must be a boolean");
    }
    return onExistingCode(c, id, async (sql) => {
      await repo.setActive(sql, id, isActive);
      return c.json({ ok: true });
    });
  }),
);

rewardCodes.put(
  "/:id",
  auditLog("reward_code_updated", [
    "tier",
    "durationDays",
    "maxUses",
    "expiresAt",
    "isActive",
  ]),
  withCodeId(async (c, id) => {
    const changes = await readPayload(c);
    // An existing code may be given a past expiry, to end it.
    const problem = rules.findCodeProblem(changes, {
      now: new Date(),
      allowPastExpiry: true,
    });
    if (problem) {
      return reject(c, problem);
    }
    if (typeof changes.isActive !== "boolean") {
      return reject(c, "isActive must be a boolean");
    }
    return onExistingCode(c, id, async (sql) => {
      await repo.updateCode(sql, id, changes);
      return c.json({ ok: true });
    });
  }),
);

rewardCodes.delete(
  "/:id",
  auditLog("reward_code_deleted"),
  withCodeId((c, id) =>
    onExistingCode(c, id, async (sql) => {
      const claims = await repo.countClaims(sql, id);
      if (claims > 0) {
        const error = `This code has ${claims} claim(s) — disable it instead of deleting.`;
        return c.json({ error }, CONFLICT);
      }
      await repo.deleteCode(sql, id);
      return c.json({ ok: true });
    }),
  ),
);
