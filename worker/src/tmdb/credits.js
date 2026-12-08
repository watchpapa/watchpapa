import { isNsfw } from "./nsfw.js";
import { numberOrZero, pickTitle, yearOf } from "./fields.js";

// Where a cast member without an order goes: after everyone who has one.
const UNORDERED = 999;

const orderOf = (member) =>
  typeof member.order === "number" ? member.order : UNORDERED;

const personOf = (member) => ({
  personId: member.id,
  name: member.name,
  profilePath: member.profile_path ?? null,
});

const crewMember = (member, job) => ({
  ...personOf(member),
  job: job ?? null,
  department: member.department ?? null,
});

// Movies and episodes: one row per person.
export function flatCredits(credits, guestStars) {
  const cast = [...(credits?.cast ?? []), ...(guestStars ?? [])].map(
    (member) => ({
      ...personOf(member),
      character: member.character ?? null,
      order: orderOf(member),
    }),
  );
  const crew = (credits?.crew ?? []).map((member) =>
    crewMember(member, member.job),
  );
  return { cast, crew };
}

const charactersOf = (member) =>
  member.roles
    ?.map((role) => role.character)
    .filter(Boolean)
    .join(" / ") || null;

// Shows: each person lists their roles or jobs over all seasons.
export function flatAggregateCredits(aggregate) {
  const cast = (aggregate?.cast ?? []).map((member) => ({
    ...personOf(member),
    character: charactersOf(member),
    order: orderOf(member),
  }));
  // Array.from also takes the "" that stands for no list.
  const crew = Array.from(aggregate?.crew ?? []).flatMap((member) =>
    Array.from(member.jobs ?? [], (entry) => crewMember(member, entry.job)),
  );
  return { cast, crew };
}

const mediaTypeOf = (credit) => (credit.media_type === "tv" ? "tv" : "movie");

function titleOf(credit, native) {
  const original = credit.original_title ?? credit.original_name;
  return {
    title: pickTitle({
      translated: credit.title ?? credit.name,
      original,
      originalLanguage: credit.original_language,
      native,
    }),
    originalTitle: original ?? "",
    originalLanguage: credit.original_language ?? null,
  };
}

function scoresOf(credit) {
  const episodes = credit.episode_count;
  return {
    popularity: numberOrZero(credit.popularity),
    voteAverage: numberOrZero(credit.vote_average),
    voteCount: numberOrZero(credit.vote_count),
    episodeCount: typeof episodes === "number" ? episodes : null,
  };
}

// One row of a person's filmography; `part` is what they did in it.
function filmographyRow(credit, native, part) {
  const date = credit.release_date || credit.first_air_date || null;
  return {
    mediaId: credit.id,
    type: credit.media_type === "tv" ? "show" : "movie",
    ...titleOf(credit, native),
    posterPath: credit.poster_path ?? null,
    ...part,
    adult: Boolean(credit.adult),
    nsfw: isNsfw(credit, mediaTypeOf(credit)),
    date,
    year: yearOf(date),
    ...scoresOf(credit),
  };
}

const asActor = (credit) => ({
  key: credit.character,
  part: { role: credit.character ?? null, job: null, department: "Acting" },
});

const asCrew = (credit) => ({
  key: credit.job,
  part: {
    role: null,
    job: credit.job ?? null,
    department: credit.department ?? null,
  },
});

// One row per title and role or job, unmerged: the frontend groups them.
export function filmography(combined, native) {
  const entries = [
    ...Array.from(combined?.cast ?? [], (c) => [c, asActor(c)]),
    ...Array.from(combined?.crew ?? [], (c) => [c, asCrew(c)]),
  ];
  const rows = new Map();
  for (const [credit, { key, part }] of entries) {
    const id = `${credit.media_type}:${credit.id}:${key ?? ""}`;
    if (!rows.has(id)) {
      rows.set(id, filmographyRow(credit, native, part));
    }
  }
  return [...rows.values()];
}
