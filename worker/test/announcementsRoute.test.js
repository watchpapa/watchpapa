import { describe, it, expect, vi, beforeEach } from "vitest";
import { announcements } from "../src/routes/announcements.js";
import { announcementsAdmin } from "../src/routes/admin/announcements.js";
import { fakeSql } from "./helpers/fakeSql.js";
import { send } from "./helpers/request.js";

const current = vi.hoisted(() => ({ database: null }));
vi.mock("postgres", () => ({ default: () => current.database.sql }));
vi.mock("../src/auth.js", async () => ({
  requireAuth: (await import("./helpers/request.js")).signIn,
  requireEditor: async (_, next) => next(),
}));

const ROW = { id: 3, title: "News", body: "Text" };

let database;

beforeEach(() => {
  database = current.database = fakeSql();
});

const statements = () =>
  database.queries.filter((q) => !q.text.includes("audit_events"));

// Contract for GET /:
// - answers the announcements that are not archived, newest first
describe("GET /", () => {
  it("lists the published announcements", async () => {
    database.on("FROM public.announcements", [ROW]);

    const res = await send(announcements, "/");

    expect(await res.json()).toEqual({ announcements: [ROW] });
    expect(statements()[0].text).toContain(
      "WHERE archived = false ORDER BY created_at DESC",
    );
  });
});

// Contract for creating (POST /) and editing (PATCH /:id):
// - title and body are trimmed and required; title <= 300, body <= 100,000
// - an empty image address is stored as null
// - editing an unknown or archived announcement is 404
describe.each([
  ["POST", "/", 201],
  ["PATCH", "/3", 200],
])("%s %s", (method, path, successStatus) => {
  const write = (body) => send(announcements, path, { method, body });

  it.each([
    ["{", "Title and body are required"],
    [{ title: "News" }, "Title and body are required"],
    [{ title: " ", body: "Text" }, "Title and body are required"],
    [
      { title: "x".repeat(301), body: "Text" },
      "Title must be 300 characters or fewer",
    ],
    [{ title: "News", body: "x".repeat(100_001) }, "Body is too long"],
  ])("rejects %#", async (body, error) => {
    const res = await write(body);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
    expect(statements()).toEqual([]);
  });

  it("stores the trimmed text", async () => {
    database.on("public.announcements", [ROW]);

    const res = await write({
      title: " News ",
      body: " Text ",
      image_url: "  ",
    });

    expect(res.status).toBe(successStatus);
    expect(await res.json()).toEqual({ announcement: ROW });
    expect(statements()[0].values.slice(0, 3)).toEqual(["News", "Text", null]);
  });
});

describe("PATCH /:id", () => {
  it("answers 404 when nothing was changed", async () => {
    const res = await send(announcements, "/3", {
      method: "PATCH",
      body: { title: "News", body: "Text" },
    });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: "Announcement not found or archived",
    });
  });
});

// Contract for archiving, restoring and deleting:
// - one statement on the announcement named in the path, then { ok: true }
// - archiving records who did it
describe("changing an announcement's state", () => {
  const user = announcements;
  const admin = announcementsAdmin;

  it.each([
    {
      app: user,
      request: "PATCH /3/archive",
      statement: "SET archived = true",
      values: ["user-1", "3"],
    },
    {
      app: admin,
      request: "PATCH /3/restore",
      statement: "SET archived = false",
      values: ["3"],
    },
    {
      app: admin,
      request: "DELETE /3",
      statement: "DELETE FROM",
      values: ["3"],
    },
  ])("handles $request", async ({ app, request, statement, values }) => {
    const [method, path] = request.split(" ");

    const res = await send(app, path, { method });

    expect(await res.json()).toEqual({ ok: true });
    expect(statements()).toHaveLength(1);
    expect(statements()[0].text).toContain(statement);
    expect(statements()[0].values).toEqual(values);
  });
});

// Contract for GET / of the admin list: every announcement, archived ones too.
describe("GET / (admin)", () => {
  it("lists all announcements", async () => {
    database.on("FROM public.announcements", [ROW]);

    const res = await send(announcementsAdmin, "/");

    expect(await res.json()).toEqual({ announcements: [ROW] });
    expect(statements()[0].text).not.toContain("WHERE");
  });
});
