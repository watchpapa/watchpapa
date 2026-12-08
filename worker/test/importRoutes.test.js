import { describe, it, expect, vi, beforeEach } from "vitest";
import { importRoutes } from "../src/routes/import.js";
import { fakeSql } from "./helpers/fakeSql.js";
import { send } from "./helpers/request.js";

const current = vi.hoisted(() => ({ database: null, kickstarted: [] }));
vi.mock("postgres", () => ({ default: () => current.database.sql }));
vi.mock("../src/auth.js", async () => ({
  requireAuth: (await import("./helpers/request.js")).signIn,
}));
vi.mock("../src/cron.js", () => ({
  kickstartJob: async (_, jobId) => current.kickstarted.push(jobId),
}));

let database;

beforeEach(() => {
  database = current.database = fakeSql();
  current.kickstarted = [];
});

const statements = () =>
  database.queries.filter((q) => !q.text.includes("audit_events"));

const film = { name: "Alien", year: "1979" };
const validBody = { uniqueFilms: [film], conflictMode: "skip" };

const post = (body) =>
  send(importRoutes, "/jobs", { method: "POST", body: body });

const many = Array.from({ length: 5001 }, () => film);

// Contract for POST /jobs:
// - an invalid body is 400 with a message naming the problem; nothing is stored
// - a chosen watchlist must belong to the user (403)
// - otherwise one pending job is stored for the user, its id is answered and it
//   is started at once
describe("POST /jobs", () => {
  const BAD_FILM =
    "each film needs a non-empty name (<=300 chars), a 4-digit year, and an optional uri (<=500 chars)";

  it.each([
    ["{", "Bad JSON"],
    [{ uniqueFilms: [film] }, "conflictMode must be 'skip' or 'overwrite'"],
    [{ conflictMode: "skip" }, "uniqueFilms must be a non-empty array"],
    [
      { ...validBody, uniqueFilms: [] },
      "uniqueFilms must be a non-empty array",
    ],
    [{ ...validBody, uniqueFilms: many }, "Maximum 5000 films per import"],
    [
      { ...validBody, ratingsSrc: {} },
      "ratingsSrc must be an array of at most 5000",
    ],
    [
      { ...validBody, watchlistSrc: many },
      "watchlistSrc must be an array of at most 5000",
    ],
    [{ ...validBody, uniqueFilms: [null] }, BAD_FILM],
    [{ ...validBody, uniqueFilms: [{ ...film, name: " " }] }, BAD_FILM],
    [
      { ...validBody, uniqueFilms: [{ ...film, name: "x".repeat(301) }] },
      BAD_FILM,
    ],
    [{ ...validBody, uniqueFilms: [{ ...film, year: 1979 }] }, BAD_FILM],
    [{ ...validBody, uniqueFilms: [{ ...film, year: "1887" }] }, BAD_FILM],
    [{ ...validBody, uniqueFilms: [{ ...film, year: "2201" }] }, BAD_FILM],
    [{ ...validBody, uniqueFilms: [{ ...film, uri: 5 }] }, BAD_FILM],
    [{ ...validBody, ratingsSrc: [{}] }, "ratingsSrc[] has an invalid film"],
    [
      { ...validBody, ratingsSrc: [{ ...film, value: 11 }] },
      "ratingsSrc[].value must be an integer 1-10",
    ],
    [
      {
        ...validBody,
        ratingsSrc: [{ ...film, value: 5, ratedAt: "1.2.2020" }],
      },
      "ratingsSrc[].ratedAt must be YYYY-MM-DD",
    ],
    [
      { ...validBody, watchlistSrc: [{}] },
      "watchlistSrc[] has an invalid film",
    ],
    [
      { ...validBody, watchlistSrc: [film] },
      "watchlistSrc[].watched must be a boolean",
    ],
    [
      { ...validBody, watchlistSrc: [{ ...film, watched: true }] },
      "Provide watchlistId or newWatchlistName",
    ],
    [
      { ...validBody, watchlistId: "abc" },
      "watchlistId must be a positive integer",
    ],
    [
      {
        ...validBody,
        ratingsSrc: [{ ...film, value: 5, ratedAt: "2020-13-45" }],
      },
      "ratingsSrc[].ratedAt must be YYYY-MM-DD",
    ],
  ])("refuses %#", async (body, error) => {
    const res = await post(body);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
    expect(statements()).toEqual([]);
  });

  it("stores the job for the user and starts it", async () => {
    database.on("INSERT INTO public.import_job", [{ id: 7 }]);
    const body = {
      ...validBody,
      watchlistSrc: [{ ...film, watched: false }],
      newWatchlistName: `  ${"n".repeat(120)}  `,
    };

    const res = await post(body);

    expect(await res.json()).toEqual({ jobId: 7 });
    expect(current.kickstarted).toEqual([7]);
    const [insert] = statements();
    expect(insert.values).toEqual([
      "user-1",
      {
        json: {
          uniqueFilms: [film],
          ratingsSrc: [],
          watchlistSrc: [{ ...film, watched: false }],
          watchlistId: null,
          newWatchlistName: "n".repeat(100),
          conflictMode: "skip",
        },
      },
      1,
    ]);
  });

  it("checks that a chosen watchlist belongs to the user", async () => {
    const res = await post({ ...validBody, watchlistId: "3" });

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: "Watchlist not found or does not belong to you",
    });
    expect(statements()).toHaveLength(1);
    expect(statements()[0].values).toEqual([3, "user-1"]);
    expect(current.kickstarted).toEqual([]);
  });

  it("audits the number of films, not the upload", async () => {
    database.on("INSERT INTO public.import_job", [{ id: 7 }]);

    await post(validBody);

    const audit = database.queries.find((q) => q.text.includes("audit_events"));
    expect(audit.values).toContain("import_job_created");
    expect(audit.values).toContain('{"total":1}');
  });
});

// Contract for the job routes: only the user's own job is read or cancelled.
describe("GET /jobs/:id", () => {
  const job = {
    status: "resolving",
    resolve_cursor: 2,
    total: 5,
    unresolved: ["X (2000)"],
    result: { ratingsImported: 1 },
    error: null,
  };

  it.each([
    ["resolving", undefined],
    ["done", ["X (2000)"]],
  ])("reports a %s job", async (status, unresolved) => {
    database.on("FROM public.import_job", [{ ...job, status }]);

    const res = await send(importRoutes, "/jobs/4");

    expect(await res.json()).toEqual({
      status,
      done: 2,
      total: 5,
      unresolvedCount: 1,
      ...(unresolved && { unresolved }),
      result: { ratingsImported: 1 },
      error: null,
    });
    expect(statements()[0].values).toEqual([4, "user-1"]);
  });

  it.each([
    ["abc", 400],
    ["0", 400],
    ["4", 404],
  ])("answers %s with %i", async (id, status) => {
    const res = await send(importRoutes, `/jobs/${id}`);

    expect(res.status).toBe(status);
  });
});

describe("DELETE /jobs/:id", () => {
  const remove = (id) =>
    send(importRoutes, `/jobs/${id}`, { method: "DELETE" });

  it("cancels the user's unfinished job", async () => {
    database.on("UPDATE public.import_job", [{ id: 4 }]);

    const res = await remove(4);

    expect(await res.json()).toEqual({ ok: true });
    expect(statements()[0].values).toEqual([4, "user-1"]);
  });

  it.each([
    ["abc", 400],
    ["4", 404],
  ])("answers %s with %i", async (id, status) => {
    expect((await remove(id)).status).toBe(status);
  });
});

describe("GET /export", () => {
  it("answers one list of rows, the account's address among them", async () => {
    database.on("from public.user_rating where", [
      { record: "rating", rating: 8 },
    ]);

    const res = await send(importRoutes, "/export");

    const { rows } = await res.json();
    expect(rows).toContainEqual({ record: "rating", rating: 8 });
    expect(rows).toContainEqual({
      record: "account",
      title: "email",
      detail: "a@b.test",
    });
  });

  // The Worker's database role bypasses row level security.
  it("reads only the signed-in user's rows", async () => {
    await send(importRoutes, "/export");

    expect(statements().length).toBeGreaterThan(0);
    for (const query of statements()) {
      expect(new Set(query.values)).toEqual(new Set(["user-1"]));
    }
  });
});
