// TMDB repeats a provider's name and logo for every country it is in. This gives
// one dictionary of providers and, per country, the ids in each kind of offer.

const WATCH_BUCKETS = ["flatrate", "rent", "buy", "free", "ads"];

// Adds the providers it meets to `providers`; null when a country has no offer.
function compactCountry(entry, providers) {
  const offers = {};
  for (const bucket of WATCH_BUCKETS) {
    const items = Array.isArray(entry?.[bucket]) ? entry[bucket] : [];
    if (items.length > 0) {
      offers[bucket] = items.map((item) => {
        providers[item.provider_id] ??= {
          name: item.provider_name,
          logo_path: item.logo_path ?? null,
        };
        return item.provider_id;
      });
    }
  }
  return Object.keys(offers).length > 0
    ? { link: entry.link ?? null, ...offers }
    : null;
}

export function compactWatchProviders(watchProviders) {
  const results = watchProviders?.results;
  if (!results || typeof results !== "object") {
    return null;
  }
  const providers = {};
  const regions = Object.fromEntries(
    Object.entries(results)
      .map(([iso, entry]) => [iso, compactCountry(entry, providers)])
      .filter(([, country]) => country),
  );
  return Object.keys(regions).length > 0 ? { providers, regions } : null;
}
