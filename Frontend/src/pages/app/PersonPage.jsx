import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import AppLayout from "../../layouts/AppLayout.jsx";
import DetailPageLayout from "../../components/detail/DetailPageLayout.jsx";
import ContentPanel from "../../components/detail/ContentPanel.jsx";
import SkeletonDetailPage from "../../components/detail/SkeletonDetailPage.jsx";
import FactList from "../../components/detail/FactList.jsx";
import Button from "../../components/ui/Button.jsx";
import { cn } from "../../lib/cn.js";
import { longDate } from "../../lib/dates.js";
import { usePersonData } from "../../features/person/hooks/usePersonData.js";
import { SORTS, sortCredits, filterCredits } from "../../features/person/lib/filmography.js";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PillTabs from "../../components/ui/PillTabs.jsx";
import Select from "../../components/ui/Select.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import { tmdbImg } from "../../lib/tmdbImage.js";
import { personJsonLd, breadcrumbJsonLd } from "../../lib/structuredData.js";
import { ageFromDate } from "../../lib/validate.js";
import { FilmIcon, UserIcon } from "../../components/icons/index.jsx";

const CREDITS_SHOWN = 40;
// Longer biographies start folded, so the filmography is not pages away.
const LONG_BIO_CHARS = 600;
const RATING_MIN_VOTES = 20;

function Biography({ text }) {
  const [isOpen, setIsOpen] = useState(false);
  const isLong = text.length > LONG_BIO_CHARS;
  return (
    <div className="max-w-[68ch]">
      <p className={cn("whitespace-pre-line text-base leading-relaxed text-text", isLong && !isOpen && "line-clamp-6")}>{text}</p>
      {isLong && (
        <Button variant="outline" size="sm" className="mt-3" aria-expanded={isOpen} onClick={() => setIsOpen((v) => !v)}>
          {isOpen ? "Show less" : "Read the full biography"}
        </Button>
      )}
    </div>
  );
}

function ProfilePicture({ name, profilePath }) {
  const imgSrc = tmdbImg(profilePath, "w342");
  return (
    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-md border border-border bg-surface-4">
      {imgSrc ? (
        <img src={imgSrc} alt={name} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-4 text-text-faint">
          <UserIcon size={40} />
          <span className="line-clamp-4 text-center text-sm font-medium leading-tight">{name}</span>
        </div>
      )}
    </div>
  );
}

function FilmographyRow({ credit }) {
  const imgSrc = tmdbImg(credit.posterPath, "w185");
  const to = credit.type === "movie" ? `/movies/${credit.mediaId}` : `/shows/${credit.mediaId}`;
  const roleText = credit.roles.length > 0 ? `as ${[...new Set(credit.roles)].join(" / ")}` : null;
  const jobText = credit.jobs.length > 0 ? [...new Set(credit.jobs.map((j) => j.job))].join(", ") : null;
  const part = [roleText, jobText].filter(Boolean).join(", ");

  return (
    <li className="border-b border-border">
      <Link to={to} className="group flex items-center gap-3 py-2 transition-colors hover:bg-surface-2">
        <span className="w-11 shrink-0 text-sm font-extrabold tabular-nums text-white">{credit.year ?? "—"}</span>
        <span className="flex h-16 w-11 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface-3 text-text-faint">
          {imgSrc ? <img src={imgSrc} alt="" className="h-full w-full object-cover" loading="lazy" /> : <FilmIcon size={14} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-1 font-bold leading-tight text-white underline-offset-4 group-hover:underline">{credit.title}</span>
          {part && <span className="line-clamp-1 text-sm text-text-muted">{part}</span>}
          <span className="flex flex-wrap gap-x-4 text-xs text-text-muted">
            <span>{credit.type === "movie" ? "Movie" : "Show"}</span>
            {credit.type === "show" && credit.episodeCount ? <span>{credit.episodeCount} episode{credit.episodeCount !== 1 ? "s" : ""}</span> : null}
          </span>
        </span>
        {credit.voteCount >= RATING_MIN_VOTES && (
          <span className="shrink-0 text-sm text-text">{credit.voteAverage.toFixed(1)}/10</span>
        )}
      </Link>
    </li>
  );
}

function PersonPage({ session, showAdult }) {
  const { id } = useParams();
  const { person, knownForDepartment, nicknames, credits, departments, isLoading, error } = usePersonData(id, showAdult);
  const [sort, setSort] = useState("newest");
  const [kind, setKind] = useState("all");
  const [department, setDepartment] = useState("all");
  const [showAllCredits, setShowAllCredits] = useState(false);

  const filmography = useMemo(
    () => sortCredits(filterCredits(credits, { kind, department }), sort),
    [credits, kind, department, sort],
  );

  const breadcrumbs = [{ label: "People", to: "/people" }, ...(person ? [{ label: person.name }] : [])];

  if (isLoading) return <AppLayout session={session} breadcrumbs={breadcrumbs}><SkeletonDetailPage /></AppLayout>;
  if (error) return <AppLayout session={session} breadcrumbs={breadcrumbs}><ErrorNote className="mt-12">{error}</ErrorNote></AppLayout>;
  if (!person) return null;

  const personOgImage = tmdbImg(person.profile_path, "w342");
  const jsonLd = [personJsonLd(person, knownForDepartment), breadcrumbJsonLd(breadcrumbs)];

  const movieCount = credits.filter((c) => c.type === "movie").length;
  const showCount = credits.filter((c) => c.type === "show").length;
  const age = person.birthday && !person.deathday ? ageFromDate(person.birthday) : null;
  const meta = [
    knownForDepartment && <span key="k">{knownForDepartment}</span>,
    person.birthday && <span key="b">Born {longDate(person.birthday)}{age != null ? ` (${age})` : ""}</span>,
    person.deathday && <span key="d">Died {longDate(person.deathday)}</span>,
    person.place_of_birth && <span key="p">{person.place_of_birth}</span>,
  ];

  const facts = [
    ...(nicknames.length > 0 ? [["Also known as", nicknames.join(", ")]] : []),
    ...(knownForDepartment ? [["Known for", knownForDepartment]] : []),
    ["Birthday", longDate(person.birthday)],
    ["Place of birth", person.place_of_birth ?? "—"],
    ...(person.deathday ? [["Died", longDate(person.deathday)]] : []),
  ];

  return (
    <AppLayout session={session} breadcrumbs={breadcrumbs}>
      <PageHead
        title={person.name}
        description={person.biography ? person.biography.slice(0, 155) : `Discover ${person.name}'s filmography on watchpapa.`}
        image={personOgImage}
        path={`/people/${id}`}
        jsonLd={jsonLd}
      />
      <DetailPageLayout
        title={person.name}
        subtitle={nicknames.length > 0 ? `Also known as ${nicknames.slice(0, 3).join(", ")}` : undefined}
        meta={meta}
        poster={<ProfilePicture name={person.name} profilePath={person.profile_path} />}
        aside={
          <ContentPanel label="Details">
            <FactList facts={facts} />
          </ContentPanel>
        }
      >
        {person.biography && (
          <ContentPanel label="Biography">
            <Biography key={id} text={person.biography} />
          </ContentPanel>
        )}

        {credits.length > 0 && (
          <ContentPanel label="Filmography">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <PillTabs
                size="sm"
                aria-label="Filmography type"
                tabs={[
                  { value: "all", label: "All", count: credits.length },
                  { value: "movie", label: "Movies", count: movieCount },
                  { value: "show", label: "Shows", count: showCount },
                ]}
                value={kind}
                onChange={setKind}
                className="w-fit max-w-full"
              />
              <Select size="sm" value={sort} onChange={setSort} options={SORTS.map((s) => ({ value: s.id, label: s.label }))} aria-label="Sort filmography" />
            </div>

            {departments.length > 1 && (
              <PillTabs
                size="sm"
                aria-label="Department"
                className="mb-4 w-fit max-w-full"
                tabs={[{ value: "all", label: "All roles" }, ...departments.map((d) => ({ value: d, label: d }))]}
                value={department}
                onChange={setDepartment}
              />
            )}

            {filmography.length === 0 ? (
              <EmptyState compact title="Nothing matches this filter." />
            ) : (
              <>
                <ol className="grid grid-cols-1 gap-x-8 2xl:grid-cols-2">
                  {(showAllCredits ? filmography : filmography.slice(0, CREDITS_SHOWN)).map((c) => <FilmographyRow key={c.key} credit={c} />)}
                </ol>
                {filmography.length > CREDITS_SHOWN && (
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => setShowAllCredits((v) => !v)}>
                    {showAllCredits ? "Show fewer" : `Show all ${filmography.length}`}
                  </Button>
                )}
              </>
            )}
          </ContentPanel>
        )}

      </DetailPageLayout>
    </AppLayout>
  );
}

export default PersonPage;
