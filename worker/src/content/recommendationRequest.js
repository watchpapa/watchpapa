// Reads the body of POST /recommendations:
// { items: [{type, id, weight?}], exclude: [{type, id}], providers?, watchRegion?, page? }

import { positiveInt } from "../env.js";
import { isValidRegion } from "../tmdb/discover.js";
import { isTmdbId } from "../tmdb/pathIds.js";
import { sampleSeeds } from "../tmdb/recommend.js";

const MAX_SEED_POOL = 40;
const MAX_EXCLUDED = 2000;
const MAX_PROVIDERS = 50;

const listOr = (value) => (Array.isArray(value) ? value : []);

const isTitle = (item) =>
  (item?.type === "movie" || item?.type === "show") && isTmdbId(item?.id);

export const titleKey = (type, id) => `${type}:${id}`;

const providersOf = (body) =>
  listOr(body?.providers)
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, MAX_PROVIDERS);

// Never a seed back, and nothing the user already has.
function excludedKeys(body, pool) {
  const excluded = listOr(body?.exclude).slice(0, MAX_EXCLUDED).filter(isTitle);
  return new Set(
    [...excluded, ...pool].map((item) => titleKey(item.type, item.id)),
  );
}

// The client sends its whole seed pool; a weighted random sample of it is used,
// so the rows change between visits. It pages by sending `page` and everything
// it has shown in `exclude`, as nothing is remembered here.
export function parseRecommendationRequest(body, maxSeeds) {
  const pool = listOr(body?.items)
    .filter(isTitle)
    .slice(0, MAX_SEED_POOL)
    .map(({ type, id, weight }) => ({ type, id, weight: Number(weight) }));
  const providers = providersOf(body);
  const region = body?.watchRegion ?? "";
  const watchRegion = isValidRegion(region) ? region : null;
  return {
    seeds: sampleSeeds(pool, maxSeeds),
    excluded: excludedKeys(body, pool),
    providers,
    watchRegion,
    wantsProviders: providers.length > 0 && Boolean(watchRegion),
    page: positiveInt(String(body?.page), 1),
  };
}
