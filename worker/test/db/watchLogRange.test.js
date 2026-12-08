import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  inRolledBackTransaction,
  readMigration,
  startTestDatabase,
} from "./helpers/database.js";
import { insertUser } from "./helpers/fixtures.js";

// Contract for migration 051_watch_log_ranges.sql, decided 2026-12-08:
// - a watch is of a movie, a show, a season or an episode; a season names its show and number, an episode also its episode number
// - a show or season watch may have a start day and an end day (watched_at); the start is never after the end
// - a show or season watch with a start day and no end day is unfinished, and a user has at most one of those per title
// - a movie or episode watch has no start day and always an end day
// - a row with neither day gets today in the profile's timezone, as before
// - unless it says is_undated ("watched, I don't remember when"): that row keeps no day, may be of any kind, and a user has at most one per title
// - neither day may be later than today there, on insert and on update
// - changing the days of a watch is written to the audit log
// - rows that existed before stay as they are

const MIGRATION = "051_watch_log_ranges.sql";
const USER_ID = "00000000-0000-0000-0000-000000000001";

let database;

before(async () => {
  database = await startTestDatabase({
    schemas: ["auditSchema.sql"],
    migrations: ["038_watch_log.sql", "049_profile_timezone.sql"],
  });
});

after(async () => {
  await database?.stop();
});

// Runs work(transaction) with a user and migration 051 applied, then rolls everything back.
function withMigration(work) {
  return inRolledBackTransaction(database.sql, async (transaction) => {
    await insertUser(transaction, USER_ID);
    await transaction.unsafe(readMigration(MIGRATION));
    return work(transaction);
  });
}

const EPISODE = {
  media_type: "episode",
  tmdb_id: 63056,
  tmdb_show_id: 1399,
  season_number: 1,
  episode_number: 1,
};
const SEASON = {
  media_type: "season",
  tmdb_id: 3624,
  tmdb_show_id: 1399,
  season_number: 1,
};
const SHOW = { media_type: "show", tmdb_id: 1399 };
const MOVIE = { media_type: "movie", tmdb_id: 603 };

async function log(sql, row) {
  const [saved] = await sql`
    insert into public.watch_log ${sql({ profile_id: USER_ID, ...row })}
    returning id, started_at::text as "startedAt", watched_at::text as "watchedAt"`;
  return saved;
}

const without = (row, column) => {
  const copy = { ...row };
  delete copy[column];
  return copy;
};

describe("051: what can be logged", () => {
  for (const [name, row] of [
    ["an episode", EPISODE],
    [
      "a season over a range",
      { ...SEASON, started_at: "2026-11-01", watched_at: "2026-11-10" },
    ],
    [
      "a show watched in one day",
      { ...SHOW, started_at: "2026-11-01", watched_at: "2026-11-01" },
    ],
    ["a show with only an end day", { ...SHOW, watched_at: "2026-11-10" }],
  ]) {
    test(`accepts ${name}`, async () => {
      const saved = await withMigration((sql) => log(sql, row));

      assert.ok(saved.id);
    });
  }

  for (const [name, row, constraint] of [
    [
      "a season without its show",
      without(SEASON, "tmdb_show_id"),
      "watch_log_place_check",
    ],
    [
      "a season without its number",
      without(SEASON, "season_number"),
      "watch_log_place_check",
    ],
    [
      "an episode without its number",
      without(EPISODE, "episode_number"),
      "watch_log_place_check",
    ],
    [
      "a movie with a start day",
      { ...MOVIE, started_at: "2026-11-01", watched_at: "2026-11-01" },
      "watch_log_range_check",
    ],
    [
      "an episode with a start day",
      { ...EPISODE, started_at: "2026-11-01", watched_at: "2026-11-01" },
      "watch_log_range_check",
    ],
    [
      "a start after the end",
      { ...SHOW, started_at: "2026-11-11", watched_at: "2026-11-10" },
      "watch_log_range_check",
    ],
    [
      "a person",
      { media_type: "person", tmdb_id: 1 },
      "watch_log_media_type_check",
    ],
  ]) {
    test(`refuses ${name}`, async () => {
      await assert.rejects(
        withMigration((sql) => log(sql, row)),
        new RegExp(constraint),
      );
    });
  }
});

describe("051: unfinished watches", () => {
  test("keeps a show that was started without giving it an end day", async () => {
    const saved = await withMigration((sql) =>
      log(sql, { ...SHOW, started_at: "2026-11-01" }),
    );

    assert.deepEqual([saved.startedAt, saved.watchedAt], ["2026-11-01", null]);
  });

  test("still gives a row with neither day today's date", async () => {
    const { saved, today } = await withMigration(async (sql) => {
      const row = await log(sql, MOVIE);
      const [{ today: berlinToday }] = await sql`
        select (now() at time zone 'Europe/Berlin')::date::text as today`;
      return { saved: row, today: berlinToday };
    });

    assert.equal(saved.watchedAt, today);
  });

  test("allows one unfinished watch of a title", async () => {
    await assert.rejects(
      withMigration(async (sql) => {
        await log(sql, { ...SHOW, started_at: "2026-11-01" });
        await log(sql, { ...SHOW, started_at: "2026-11-02" });
      }),
      /watch_log_one_unfinished_idx/,
    );
  });
});

describe("051: no day in the future", () => {
  test("refuses a start day later than today", async () => {
    await assert.rejects(
      withMigration((sql) => log(sql, { ...SHOW, started_at: "2999-01-01" })),
      /WATCHED_AT_IN_FUTURE/,
    );
  });

  test("refuses to finish a watch on a later day than today", async () => {
    await assert.rejects(
      withMigration(async (sql) => {
        const { id } = await log(sql, { ...SHOW, started_at: "2026-11-01" });
        await sql`update public.watch_log set watched_at = '2999-01-01' where id = ${id}`;
      }),
      /WATCHED_AT_IN_FUTURE/,
    );
  });
});

describe("051: audit and existing rows", () => {
  test("writes finishing a watch to the audit log", async () => {
    const events = await withMigration(async (sql) => {
      const { id } = await log(sql, { ...SHOW, started_at: "2026-11-01" });
      await sql`update public.watch_log set watched_at = '2026-11-10' where id = ${id}`;
      return sql`
        select action, user_id, body->>'started_at' as "startedAt", body->>'watched_at' as "watchedAt"
        from public.audit_events`;
    });

    assert.deepEqual(
      events.map((event) => ({ ...event })),
      [
        {
          action: "watch_updated",
          user_id: USER_ID,
          startedAt: "2026-11-01",
          watchedAt: "2026-11-10",
        },
      ],
    );
  });

  test("leaves a row logged before the migration as it was", async () => {
    const row = await inRolledBackTransaction(database.sql, async (sql) => {
      await insertUser(sql, USER_ID);
      // Not log(): started_at does not exist yet.
      await sql`
        insert into public.watch_log (profile_id, media_type, tmdb_id, watched_at)
        values (${USER_ID}, 'show', 1399, '2026-09-05')`;
      await sql.unsafe(readMigration(MIGRATION));
      const [saved] = await sql`
        select media_type, started_at, watched_at::text as "watchedAt" from public.watch_log`;
      return { ...saved };
    });

    assert.deepEqual(row, {
      media_type: "show",
      started_at: null,
      watchedAt: "2026-09-05",
    });
  });
});

describe("051: watched, with no date remembered", () => {
  for (const [name, row] of [
    ["a movie", MOVIE],
    ["a show", SHOW],
    ["a season", SEASON],
    ["an episode", EPISODE],
  ]) {
    test(`keeps ${name} without any day`, async () => {
      const saved = await withMigration((sql) =>
        log(sql, { ...row, is_undated: true }),
      );

      assert.deepEqual([saved.startedAt, saved.watchedAt], [null, null]);
    });
  }

  for (const [name, days] of [
    ["a finish day", { watched_at: "2026-11-10" }],
    ["a start day", { started_at: "2026-11-01" }],
  ]) {
    test(`refuses an undated watch with ${name}`, async () => {
      await assert.rejects(
        withMigration((sql) =>
          log(sql, { ...SHOW, is_undated: true, ...days }),
        ),
        /watch_log_range_check/,
      );
    });
  }

  test("allows one undated watch of a title", async () => {
    await assert.rejects(
      withMigration(async (sql) => {
        await log(sql, { ...MOVIE, is_undated: true });
        await log(sql, { ...MOVIE, is_undated: true });
      }),
      /watch_log_one_undated_idx/,
    );
  });

  test("lets a title have an undated watch and one still being watched", async () => {
    const saved = await withMigration(async (sql) => {
      await log(sql, { ...SHOW, is_undated: true });
      return log(sql, { ...SHOW, started_at: "2026-11-01" });
    });

    assert.ok(saved.id);
  });
});
