// Where a title can be watched, and what of that is worth telling someone.

// TMDB's kinds of offer, best first.
const OFFERS = ["flatrate", "free", "ads", "rent", "buy"];
const PAID = ["rent", "buy"];

// Watching without paying extra beats paying, which beats not at all.
const WATCH_RANK = 0;
const PAY_RANK = 1;
const NO_RANK = 2;

const rankOf = (offer) => (PAID.includes(offer) ? PAY_RANK : WATCH_RANK);

const byQuality = (left, right) =>
  OFFERS.indexOf(left.offer) - OFFERS.indexOf(right.offer);

export function currentOffers(watchProviders, regions) {
  return regions.flatMap((region) =>
    OFFERS.flatMap((offer) =>
      (watchProviders?.results?.[region]?.[offer] ?? []).map((provider) => ({
        region,
        providerId: provider.provider_id,
        offer,
      })),
    ),
  );
}

const onServices = (offers, region, providerIds) =>
  offers
    .filter((offer) => offer.region === region)
    .filter((offer) => providerIds.includes(offer.providerId))
    .sort(byQuality);

// The best kind of offer on the viewer's services there, and who makes it.
function bestOn(offers, region, providerIds) {
  const found = onServices(offers, region, providerIds);
  if (found.length === 0) {
    return null;
  }
  const [{ offer }] = found;
  return {
    region,
    offer,
    providerIds: found
      .filter((entry) => entry.offer === offer)
      .map((entry) => entry.providerId),
  };
}

// What became better in one country, or null.
function gainIn(region, { offers, known, providerIds }) {
  const best = bestOn(offers, region, providerIds);
  const before = bestOn(known, region, providerIds);
  if (
    !best ||
    rankOf(best.offer) >= (before ? rankOf(before.offer) : NO_RANK)
  ) {
    return null;
  }
  return { ...best, was: before?.offer ?? null };
}

// The viewer's countries are tried in their order; one looked at for the first
// time has nothing to compare with.
export function offerNews({ regions, checkedRegions, ...viewer }) {
  for (const region of regions.filter((r) => checkedRegions.includes(r))) {
    const gain = gainIn(region, viewer);
    if (gain) {
      return gain;
    }
  }
  return null;
}

// Where the viewer can already watch it without paying extra, or null.
export function includedOn({ offers, regions, providerIds }) {
  for (const region of regions) {
    const best = bestOn(offers, region, providerIds);
    if (best && rankOf(best.offer) === WATCH_RANK) {
      return { region, providerIds: best.providerIds };
    }
  }
  return null;
}
