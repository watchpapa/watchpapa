import { GiftIcon } from "../../../components/icons/index.jsx";
import { titleNotificationText } from "../../../lib/notificationFeed.js";

const PEOPLE = {
  new_observer: (name, profile) => ({ headline: `${name} started observing you`, to: profile }),
  observe_request: (name) => ({ headline: `${name} requested to observe you`, to: "/observe-requests" }),
  request_accepted: (name, profile) => ({ headline: `${name} accepted your observe request`, to: profile }),
};

// An episode notice opens its season; the others open the title.
function titlePath({ type, media_type: mediaType, tmdb_id: tmdbId, detail }) {
  const title = `/${mediaType === "movie" ? "movies" : "shows"}/${tmdbId}`;
  return type === "episodes" ? `${title}/seasons/${detail.season}` : title;
}

// What a notification row shows. `words` names the title, services and country
// of a notice about a title (useNotificationWords). Kept standalone (not in a
// page module) to avoid circular imports between the bell and the page.
export function notificationContent(n, words) {
  if (n.media_type) {
    return { ...titleNotificationText(n, words), to: titlePath(n) };
  }
  if (n.type === "tier_reward") {
    return { headline: "You've been given a plan upgrade", to: "/subscription", icon: GiftIcon };
  }
  const profile = n.actor_username ? `/u/${n.actor_username}` : "/notifications";
  return PEOPLE[n.type]?.(n.actor_username ?? "Someone", profile) ?? { headline: "Notification", to: "/notifications" };
}
