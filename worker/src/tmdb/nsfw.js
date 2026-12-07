// Extra "hide when adult content is off" detection beyond TMDB's own `adult`
// flag, which misses softcore/erotica titles that are only tagged via
// keywords. Every tunable (keyword ids, title regex) lives here so adjusting
// a category is a one-line change in one file.

// TMDB keyword ids for genuinely adult/softcore/erotica content. Deliberately
// narrow — generic keywords like "nudity" or "erotic thriller" hit mainstream
// titles and are intentionally NOT included.
const KEYWORD = Object.freeze({
  porn: 356759,
  pornFilms: 345933,
  pornClassic: 345881,
  featurePorn: 190366,
  pornParody: 155139,
  alternativePorn: 322288,
  softcore: 155477,
  eroticMovie: 190370,
  eroticFilm: 343572,
  erotic: 256466,
  pinkFilm: 159551,
  hentai: 198385,
  sexploitation: 10053,
  sexsploitation: 335048,
});

export const NSFW_KEYWORD_IDS = new Set(Object.values(KEYWORD));

export const NSFW_TITLE_RE =
  /\b(porn\w*|xxx|hentai|soft-?core|erotica?|sex\s*tape|nudes?)\b/i;

// Ids that would otherwise false-positive on the title regex (franchise names,
// mainstream titles that happen to contain a flagged word). Checked before the
// regex so a real title never gets hidden by accident. Empty until a specific
// collision is found in practice — e.g. the "xXx" franchise or "Sex Tape" (2014).
export const NSFW_ALLOW_IDS = { movie: new Set(), tv: new Set() };

// TMDB reads a pipe-joined list as "any of these" (a comma would mean "all").
const anyOf = (ids) => ids.join("|");

// For discover's `without_keywords`: exclude a result with any of these.
export function withoutKeywordsParam() {
  return anyOf([...NSFW_KEYWORD_IDS]);
}

// For discover's `with_keywords`: the hidden "Adult" rows select the same list
// instead of excluding it. discoverParams() still adds `without_keywords` when
// `include_adult` is off, so such a request matches nothing.
export function withKeywordsParam() {
  return anyOf([...NSFW_KEYWORD_IDS]);
}

// The same ids as user-facing categories for the /adult page's filter
// (GET /api/content/adult/categories). The frontend sends `ids` straight back as
// the `keyword` query param.
export const NSFW_CATEGORIES = [
  {
    key: "porn",
    label: "Adult film",
    ids: anyOf([
      KEYWORD.porn,
      KEYWORD.pornFilms,
      KEYWORD.pornClassic,
      KEYWORD.featurePorn,
      KEYWORD.alternativePorn,
    ]),
  },
  { key: "parody", label: "Adult parody", ids: anyOf([KEYWORD.pornParody]) },
  { key: "softcore", label: "Softcore", ids: anyOf([KEYWORD.softcore]) },
  {
    key: "erotic",
    label: "Erotic",
    ids: anyOf([KEYWORD.eroticMovie, KEYWORD.eroticFilm, KEYWORD.erotic]),
  },
  { key: "pink", label: "Pink film", ids: anyOf([KEYWORD.pinkFilm]) },
  { key: "hentai", label: "Hentai", ids: anyOf([KEYWORD.hentai]) },
  {
    key: "sexploitation",
    label: "Sexploitation",
    ids: anyOf([KEYWORD.sexploitation, KEYWORD.sexsploitation]),
  },
];

// "155477|198385" -> "155477|198385" (only ids from the curated set kept);
// "" / junk / anything outside the set -> null (caller falls back to the full list).
export function parseNsfwKeywordIds(raw) {
  if (!raw || typeof raw !== "string") return null;
  const ids = raw
    .split("|")
    .map((s) => Number.parseInt(s, 10))
    .filter((n) => NSFW_KEYWORD_IDS.has(n));
  return ids.length > 0 ? anyOf(ids) : null;
}

// Movie keywords append_to_response = { keywords: [{id,name}] }; TV = { results: [...] }.
function keywordIds(keywordsField) {
  const arr = keywordsField?.keywords ?? keywordsField?.results ?? [];
  return Array.isArray(arr) ? arr.map((k) => k.id) : [];
}

function titleHit(...titles) {
  return titles.some(
    (t) => typeof t === "string" && t && NSFW_TITLE_RE.test(t),
  );
}

// raw: a TMDB movie/tv/person-credit-ish object. Accepts either a raw `keywords`
// append_to_response field, or a pre-extracted `keywordIdList` array of ids.
// `type` ("movie"|"tv") is only used to look up the allowlist; defaults to "movie".
export function isNsfw(raw, type = "movie") {
  if (!raw) return false;
  if (raw.adult) return true;
  const ids = raw.keywordIdList ?? keywordIds(raw.keywords);
  if (ids.some((id) => NSFW_KEYWORD_IDS.has(id))) return true;
  if (NSFW_ALLOW_IDS[type]?.has(raw.id)) return false;
  return titleHit(raw.title, raw.original_title, raw.name, raw.original_name);
}

export function filterNsfw(rows, includeAdult, type = "movie") {
  if (includeAdult) return rows;
  return rows.filter((r) => !isNsfw(r, type));
}
