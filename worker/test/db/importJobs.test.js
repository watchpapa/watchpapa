import { after, before, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { kickstartJob, runImportTick } from "../../src/cron.js";
import { startTestDatabase } from "./helpers/database.js";
import { insertUser } from "./helpers/fixtures.js";

// Contract for the import job runner, run against a throwaway Postgres with only
// TMDB faked:
// - one tick takes the oldest unfinished job and advances it by two chunks
// - each chunk saves its ratings and watchlist rows at once, creates a new
//   watchlist only once, and lists the films TMDB does not know
// - a finished job is "done", with its totals and one audit row
// - a rating that exists is kept ("skip") or replaced ("overwrite"); a watched
//   item never becomes unwatched
// - a TMDB failure leaves the job for the next tick
// - rows the database refuses fail the job, so that it cannot block the others

const USER = "00000000-0000-0000-0000-000000000001";

let database;
let sql;
let env;
// name -> TMDB id; a film that is not listed is unknown to TMDB.
let tmdbFilms;
let isTmdbBroken;

before(async () => {
  database = await startTestDatabase({
    schemas: ["importSchema.sql"],
    migrations: ["048_import_jobs.sql"],
  });
  sql = database.sql;
  await insertUser(sql, USER);
  env = {
    HYPERDRIVE: { connectionString: database.url },
    TMDB_API_KEY_SECRET: "KEY",
    IMPORT_CHUNK_MAX: "1",
  };
  mock.method(globalThis, "fetch", async (address) => {
    const url = new URL(address);
    if (isTmdbBroken) {
      return new Response("", { status: 401 });
    }
    if (url.pathname.endsWith("/movie/999")) {
      return new Response("", { status: 401 });
    }
    const id = tmdbFilms[url.searchParams.get("query")];
    return Response.json({ results: id ? [{ id }] : [] });
  });
  mock.method(console, "error", () => {});
});

after(async () => {
  mock.restoreAll();
  await database?.stop();
});

beforeEach(async () => {
  tmdbFilms = { A: 11, B: 22, C: 33 };
  isTmdbBroken = false;
  await sql`delete from public.import_job`;
  await sql`delete from public.watchlist`;
  await sql`delete from public.user_rating`;
  await sql`delete from public.audit_events`;
});

const film = (name) => ({ name, year: "2000" });

async function createJob({
  films = ["A"],
  ratings = [],
  watchlist = [],
  payload = {},
  status = "pending",
  resolved = {},
} = {}) {
  const full = {
    uniqueFilms: films.map(film),
    ratingsSrc: ratings.map(([name, value]) => ({
      ...film(name),
      value,
      ratedAt: "2020-05-01",
    })),
    watchlistSrc: watchlist.map(([name, watched]) => ({
      ...film(name),
      watched,
    })),
    watchlistId: null,
    newWatchlistName: watchlist.length ? "Imported" : null,
    conflictMode: "skip",
    ...payload,
  };
  const [row] = await sql`
    insert into public.import_job (profile_id, status, payload, total, resolved)
    values (${USER}, ${status}, ${sql.json(full)}, ${films.length}, ${sql.json(resolved)})
    returning id`;
  return Number(row.id);
}

async function readJob(id) {
  const [job] = await sql`select * from public.import_job where id = ${id}`;
  return job;
}

// The driver returns its own array type, so rows are copied into a plain one.
const ratingRows = async () => [
  ...(await sql`select tmdb_id::int, value, created_at::date::text as day
    from public.user_rating order by tmdb_id`),
];
const itemRows = async () => [
  ...(await sql`select tmdb_id::int, watched from public.watchlist_item order by tmdb_id`),
];
// Over this direct connection the driver stores the body as a JSON string. Live
// rows (through Hyperdrive) have been objects since mid-October 2026, so both
// forms are accepted here.
const auditRows = async () =>
  (await sql`select action, body from public.audit_events`).map((row) => ({
    action: row.action,
    body: typeof row.body === "string" ? JSON.parse(row.body) : row.body,
  }));

async function addWatchlist() {
  const [row] = await sql`
    insert into public.watchlist (profile_id, name) values (${USER}, 'Mine') returning id`;
  return Number(row.id);
}

describe("runImportTick", () => {
  test("advances two chunks per tick until the job is done", async () => {
    const id = await createJob({
      films: ["A", "B", "Nope"],
      ratings: [
        ["A", 7],
        ["B", 8],
      ],
      watchlist: [
        ["A", true],
        ["B", false],
      ],
    });

    await runImportTick(env);

    let job = await readJob(id);
    assert.equal(job.status, "resolving");
    assert.equal(job.resolve_cursor, 2);
    assert.deepEqual(await ratingRows(), [
      { tmdb_id: 11, value: 7, day: "2020-05-01" },
      { tmdb_id: 22, value: 8, day: "2020-05-01" },
    ]);

    await runImportTick(env);

    job = await readJob(id);
    assert.equal(job.status, "done");
    assert.deepEqual(job.unresolved, ["Nope (2000)"]);
    assert.deepEqual(job.result, {
      ratingsImported: 2,
      ratingsSkipped: 0,
      watchlistAdded: 2,
      watchlistSkipped: 0,
    });
    assert.deepEqual(await itemRows(), [
      { tmdb_id: 11, watched: true },
      { tmdb_id: 22, watched: false },
    ]);
    const lists = await sql`select name from public.watchlist`;
    assert.deepEqual([...lists], [{ name: "Imported" }]);
    const audit = await auditRows();
    assert.equal(audit.length, 1);
    assert.equal(audit[0].action, "import_committed");
    assert.equal(audit[0].body.jobId, id);
    assert.equal(audit[0].body.ratingsImported, 2);
  });

  test("takes only the oldest unfinished job", async () => {
    const first = await createJob();
    const second = await createJob();

    await runImportTick(env);

    assert.equal((await readJob(first)).status, "done");
    assert.equal((await readJob(second)).status, "pending");
  });

  for (const [conflictMode, value] of [
    ["skip", 3],
    ["overwrite", 9],
  ]) {
    test(`${conflictMode}: an existing rating ends up as ${value}`, async () => {
      await sql`insert into public.user_rating (profile_id, media_type, tmdb_id, value)
        values (${USER}, 'movie', 11, 3)`;
      await createJob({ ratings: [["A", 9]], payload: { conflictMode } });

      await runImportTick(env);

      assert.equal((await ratingRows())[0].value, value);
    });
  }

  test("adds to a chosen watchlist and keeps an item watched", async () => {
    const watchlistId = await addWatchlist();
    await sql`insert into public.watchlist_item (watchlist_id, media_type, tmdb_id, watched)
      values (${watchlistId}, 'movie', 11, true)`;
    await createJob({
      watchlist: [["A", false]],
      payload: { watchlistId, newWatchlistName: null },
    });

    await runImportTick(env);

    assert.deepEqual(await itemRows(), [{ tmdb_id: 11, watched: true }]);
  });

  test("leaves the job for the next tick when TMDB fails", async () => {
    const id = await createJob({
      payload: {
        uniqueFilms: [{ ...film("A"), uri: "themoviedb.org/movie/999" }],
      },
    });

    await runImportTick(env);

    const job = await readJob(id);
    assert.equal(job.status, "pending");
    assert.equal(job.resolve_cursor, 0);
  });

  test("commits a job left in 'committing' in one go", async () => {
    const id = await createJob({
      status: "committing",
      ratings: [["A", 6]],
      resolved: { "a|||2000": 11 },
    });

    await runImportTick(env);

    const job = await readJob(id);
    assert.equal(job.status, "done");
    assert.equal(job.result.ratingsImported, 1);
    assert.equal((await auditRows()).length, 1);
  });

  test("fails such a job with the plan's message at the watchlist limit", async () => {
    await addWatchlist();
    const id = await createJob({
      status: "committing",
      watchlist: [["A", false]],
      resolved: { "a|||2000": 11 },
    });

    await runImportTick(env);

    const job = await readJob(id);
    assert.equal(job.status, "failed");
    assert.equal(job.error, "Your free plan allows up to 1 watchlist(s).");
  });
});

describe("a chunk the database refuses", () => {
  test("fails the job at the watchlist limit and lets the next one run", async () => {
    await addWatchlist();
    const stuck = await createJob({ watchlist: [["A", false]] });
    const next = await createJob();

    await runImportTick(env);
    await runImportTick(env);

    const job = await readJob(stuck);
    assert.equal(job.status, "failed");
    assert.equal(job.error, "Your free plan allows up to 1 watchlist(s).");
    assert.equal((await readJob(next)).status, "done");
  });

  test("fails the job for a date that does not exist", async () => {
    const id = await createJob({
      payload: {
        ratingsSrc: [{ ...film("A"), value: 5, ratedAt: "2020-13-45" }],
      },
    });

    await runImportTick(env);

    assert.equal((await readJob(id)).status, "failed");
  });

  test("fails the job when its watchlist is gone", async () => {
    const id = await createJob({
      watchlist: [["A", false]],
      payload: { watchlistId: 123456, newWatchlistName: null },
    });

    await runImportTick(env);

    const job = await readJob(id);
    assert.equal(job.status, "failed");
    assert.equal(job.error, "Watchlist not found or does not belong to you");
  });
});

describe("kickstartJob", () => {
  test("advances the new job by one chunk", async () => {
    const id = await createJob({ films: ["A", "B"] });

    await kickstartJob(env, id);

    assert.equal((await readJob(id)).resolve_cursor, 1);
  });

  test("ignores a finished job", async () => {
    const id = await createJob({ status: "cancelled" });

    await kickstartJob(env, id);

    assert.equal((await readJob(id)).resolve_cursor, 0);
  });
});
