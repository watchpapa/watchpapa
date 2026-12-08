// What the bell says about titles, and how it groups and filters.
import { localDay } from "./watchActivity.js";

export const NOTIFICATION_FILTERS = [
  { value: "all", label: "All", types: null },
  { value: "episodes", label: "Episodes", types: ["episodes"] },
  { value: "movies", label: "Movies", types: ["movie_release"] },
  { value: "streaming", label: "Streaming", types: ["streaming"] },
  { value: "people", label: "People", types: ["new_observer", "observe_request", "request_accepted"] },
];

const WATCH_OFFERS = ["flatrate", "free", "ads"];

const dayText = (day, options) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(new Date(`${day}T00:00:00Z`));

const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;

function episodeHeadline({ season, first, last, isPremiere, isFinale, isWholeSeason }, title) {
  const count = last - first + 1;
  if (isWholeSeason) return `All ${count} episodes of ${title} season ${season} are out`;
  if (isPremiere && count > 1) return `Season ${season} of ${title} has started with ${count} episodes`;
  if (isPremiere) return season === 1 ? `${title} has premiered` : `Season ${season} of ${title} has started`;
  if (isFinale) return `The season ${season} finale of ${title} is out`;
  return count === 1 ? `${title} S${season}E${first} is out` : `${title} S${season}E${first} to E${last} are out`;
}

// "since March" tells how long you have waited; this month that says nothing.
function reasonText({ reason, listName, listedOn }, today) {
  if (reason === "following") return "It's on your calendar.";
  if (reason !== "list") return null;
  if (!listedOn || listedOn.slice(0, 7) === today.slice(0, 7)) return `It's on your “${listName}” list.`;
  const isThisYear = listedOn.slice(0, 4) === today.slice(0, 4);
  const since = dayText(listedOn, { month: "long", ...(isThisYear ? {} : { year: "numeric" }) });
  return `It's been on your “${listName}” list since ${since}.`;
}

function standingText({ state, waiting, at }) {
  if (state === "caught_up") return "You're caught up.";
  if (state === "waiting") return `You have ${plural(waiting, "episode")} to watch first.`;
  if (state !== "behind") return null;
  const behind = `${plural(waiting, "episode")} behind.`;
  return at ? `You're at S${at.season}E${at.episode}, ${behind}` : `You're ${behind}`;
}

// Where it can be watched, said under a release.
function whereText({ offer, providerIds }, services) {
  if (!providerIds?.length) return null;
  if (offer === "rent") return `You can rent it on ${services}.`;
  if (offer === "buy") return `You can buy it on ${services}.`;
  return `Included on ${services}.`;
}

const ARRIVAL_HEADLINES = {
  flatrate: (title, services) => `${title} is now on ${services}`,
  free: (title, services) => `${title} is now free on ${services}`,
  ads: (title, services) => `${title} is now free with ads on ${services}`,
  rent: (title, services) => `${title} can now be rented on ${services}`,
  buy: (title, services) => `${title} can now be bought on ${services}`,
};

function arrival(detail, { title, services, today }) {
  const isNoLongerPaid = detail.was && WATCH_OFFERS.includes(detail.offer);
  const headline = isNoLongerPaid ? `${title} is now included on ${services}` : ARRIVAL_HEADLINES[detail.offer](title, services);
  const lead = isNoLongerPaid
    ? `No need to ${detail.was} it any more.`
    : detail.offer === "flatrate" && "Included in your subscription.";
  return [headline, [lead, reasonText(detail, today)]];
}

const RELEASE_HEADLINES = {
  cinema: (title) => `${title} is in cinemas`,
  digital: (title) => `${title} is out digitally`,
  release: (title) => `${title} is out`,
};

const WORDING = {
  episodes: (detail, { title, services, today }) => [
    episodeHeadline(detail, title),
    [standingText(detail) ?? reasonText(detail, today), whereText(detail, services)],
  ],
  movie_release: (detail, { title, services, today }) => [
    RELEASE_HEADLINES[detail.kind](title),
    [reasonText(detail, today), whereText(detail, services)],
  ],
  streaming: arrival,
};

// `services` are the names of the providers in the detail, already joined.
export function titleNotificationText({ type, detail }, words) {
  const [headline, sentences] = WORDING[type](detail, words);
  return { headline, context: sentences.filter(Boolean).join(" ") };
}

function dayLabel(day, today) {
  const daysAgo = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);
  if (daysAgo <= 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  const isThisYear = day.slice(0, 4) === today.slice(0, 4);
  return dayText(day, isThisYear ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" });
}

// [{ label, items }] in the order given, which is newest first.
export function groupByDay(items, today) {
  const groups = new Map();
  for (const item of items) {
    const day = localDay(item.deliver_at);
    if (!groups.has(day)) groups.set(day, { day, label: dayLabel(day, today), items: [] });
    groups.get(day).items.push(item);
  }
  return [...groups.values()];
}
