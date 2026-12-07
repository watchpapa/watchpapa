// A throwaway Postgres for the database tests: starts postgres:17 in Docker, loads the
// bootstrap, the baseline and the migrations the test needs, and hands back a connection.
// Nothing touches the real Supabase project. Docker must be running.
//
//   const database = await startTestDatabase({ migrations: ["038_watch_log.sql"] });
//   ... database.sql`select 1` ...
//   await database.stop();

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../../..");
const MIGRATIONS_DIR = resolve(ROOT, "Backend/src/db/migrations");

const READY_ATTEMPTS = 120;
const READY_POLL_INTERVAL_MS = 500;
const ROLLBACK = Symbol("rollback");

function docker(...args) {
  return execFileSync("docker", args, { encoding: "utf8" }).trim();
}

function startContainer() {
  const id = docker(
    "run",
    "-d",
    "--rm",
    "-e",
    "POSTGRES_PASSWORD=pw",
    "-p",
    "127.0.0.1::5432",
    "postgres:17",
  );
  const port = /:(\d+)\s*$/m.exec(docker("port", id, "5432/tcp"))?.[1];
  if (!port) throw new Error("the Postgres container has no mapped port");
  return { id, url: `postgresql://postgres:pw@127.0.0.1:${port}/postgres` };
}

// A connection with the same driver and settings as the Worker (src/db.js), so a DATE comes
// back the same way. One connection, because a test that needs two requests at the same time
// opens two.
export function openConnection(url) {
  return postgres(url, { max: 1, fetch_types: false, prepare: false });
}

const sleep = (ms) =>
  new Promise((resolveDelay) => setTimeout(resolveDelay, ms));

// The image restarts Postgres once while it initialises, so "ready" means two answers in a row.
async function waitUntilReady(url) {
  let answers = 0;
  for (let attempt = 0; attempt < READY_ATTEMPTS; attempt++) {
    const probe = postgres(url, { max: 1, connect_timeout: 2 });
    try {
      await probe`select 1`;
      answers++;
      if (answers === 2) return;
    } catch {
      answers = 0;
    } finally {
      await probe.end({ timeout: 1 });
    }
    await sleep(READY_POLL_INTERVAL_MS);
  }
  throw new Error("the Postgres container did not become ready");
}

// The text of a migration file, for tests that apply it themselves (inside a transaction).
export function readMigration(name) {
  return readFileSync(resolve(MIGRATIONS_DIR, name), "utf8");
}

// `schemas` are SQL files in test/db, loaded after the baseline and before the
// migrations.
export async function startTestDatabase({
  schemas = [],
  migrations = [],
} = {}) {
  const container = startContainer();
  try {
    await waitUntilReady(container.url);
    const sql = openConnection(container.url);
    const files = [
      resolve(HERE, "../bootstrap.sql"),
      resolve(HERE, "../baseline.sql"),
      ...schemas.map((name) => resolve(HERE, "..", name)),
      ...migrations.map((name) => resolve(MIGRATIONS_DIR, name)),
    ];
    for (const file of files) {
      await sql.unsafe(readFileSync(file, "utf8"));
    }
    return {
      sql,
      // For tests that need a second connection, e.g. two requests at the same time.
      url: container.url,
      async stop() {
        await sql.end({ timeout: 2 });
        docker("rm", "-f", container.id);
      },
    };
  } catch (error) {
    docker("rm", "-f", container.id);
    throw error;
  }
}

// Runs work(transaction) and always rolls back, so each test leaves the database as it was.
export async function inRolledBackTransaction(sql, work) {
  let result;
  try {
    await sql.begin(async (transaction) => {
      result = await work(transaction);
      throw ROLLBACK;
    });
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
  return result;
}
