// Replaces fetch with a TMDB that answers by address.
//
//   const tmdb = fakeTmdb({ "/3/movie/5": { id: 5 } });
//   tmdb.paths()   // what was asked for, in order
//
// An answer may be an object (200), a status number, or a function of the URL.
// An address that was not set up is 404. Undo with vi.unstubAllGlobals().
import { vi } from "vitest";

export function fakeTmdb(answers = {}) {
  const asked = [];
  vi.stubGlobal("fetch", async (input) => {
    const url = new URL(input);
    asked.push(url);
    const set = answers[url.pathname];
    const answer = typeof set === "function" ? set(url) : set;
    if (answer === undefined) {
      return new Response("missing", { status: 404 });
    }
    return typeof answer === "number"
      ? new Response("refused", { status: answer })
      : Response.json(answer);
  });
  return {
    asked,
    paths: () => asked.map((url) => url.pathname),
    query: (index) => Object.fromEntries(asked[index].searchParams),
  };
}

export const TMDB_ENV = { TMDB_API_KEY_SECRET: "key" };
