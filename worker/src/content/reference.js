// Shapes of the lists that describe countries and streaming services.

const LAST_PRIORITY = 9999;

export const sortedCountries = (rows) =>
  rows
    .map((row) => ({
      code: row.iso_3166_1,
      name: row.english_name,
      nativeName: row.native_name,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

const priorityIn = (provider, region) =>
  provider.display_priorities?.[region] ??
  provider.display_priority ??
  LAST_PRIORITY;

// Each provider once, with its best priority in the region, best first. `lists`
// are TMDB answers; a failed one is null.
export function mergeProviders(lists, region) {
  const byId = new Map();
  for (const provider of lists.flatMap((list) => list?.results ?? [])) {
    const priority = priorityIn(provider, region);
    const known = byId.get(provider.provider_id);
    if (!known || priority < known.priority) {
      byId.set(provider.provider_id, {
        id: provider.provider_id,
        name: provider.provider_name,
        logo_path: provider.logo_path ?? null,
        priority,
      });
    }
  }
  return [...byId.values()].sort((a, b) => a.priority - b.priority);
}
