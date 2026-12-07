import { tmdbFetch, TmdbNotFound } from "../tmdb/client.js";
import { resolveTmdbIdFromLetterboxdUri } from "../lib/letterboxdUri.js";
import { TTL } from "../tmdb/lists.js";

// The linked movie, or null if the link leads nowhere. A TMDB failure other than
// "not found" is passed on.
async function findByUri(env, uri) {
  const tmdbId = await resolveTmdbIdFromLetterboxdUri(uri).catch(() => null);
  if (!tmdbId) {
    return null;
  }
  try {
    return await tmdbFetch(env, `/movie/${tmdbId}`, {}, { ttl: TTL.movie });
  } catch (error) {
    if (error instanceof TmdbNotFound) {
      return null;
    }
    throw error;
  }
}

async function findByName(env, { name, year }) {
  try {
    const data = await tmdbFetch(
      env,
      "/search/movie",
      { query: name, year, include_adult: false, page: 1 },
      { ttl: TTL.search },
    );
    const results = data.results ?? [];
    const fromYear = results.find((r) =>
      (r.release_date ?? "").startsWith(year),
    );
    return fromYear ?? results[0] ?? null;
  } catch {
    return null;
  }
}

async function resolveOne(env, { name, year, uri }) {
  const linked = uri ? await findByUri(env, uri) : null;
  return linked ?? findByName(env, { name, year });
}

// Resolves a chunk of { name, year, uri? } items to TMDB ids, in order —
// out[i] is `{ tmdbId }` or `null` for items[i]. One at a time, to stay inside
// the Worker's connection limit.
export async function resolveChunk(env, items) {
  const out = [];
  for (const item of items) {
    const match = await resolveOne(env, {
      name: item.name.trim(),
      year: item.year,
      uri: item.uri?.trim() || null,
    });
    out.push(match ? { tmdbId: match.id } : null);
  }
  return out;
}
