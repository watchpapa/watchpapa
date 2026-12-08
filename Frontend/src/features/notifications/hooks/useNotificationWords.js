import { useEffect, useState } from "react";
import { apiFetch } from "../../../lib/api.js";
import { localDay } from "../../../lib/watchActivity.js";
import { useContentBatch } from "../../content/hooks/useContentBatch.js";

const providerLists = new Map(); // region -> promise of [[id, name]]

function providersIn(region) {
  if (!providerLists.has(region)) {
    const list = apiFetch(`/api/content/watch/providers?type=all&region=${region}`)
      .then((data) => (data.providers ?? []).map((provider) => [provider.id, provider.name]))
      .catch(() => {
        providerLists.delete(region);
        return [];
      });
    providerLists.set(region, list);
  }
  return providerLists.get(region);
}

// Notifications hold only ids. This looks up the names they are shown with and
// gives, for each notification about a title, its words and poster.
export function useNotificationWords(items) {
  const ofTitles = items.filter((item) => item.media_type);
  const { cards, cardKey } = useContentBatch(ofTitles.map((item) => ({ type: item.media_type, id: item.tmdb_id })));
  const regions = [...new Set(ofTitles.map((item) => item.detail.providerIds?.length && item.detail.region).filter(Boolean))].sort().join(",");
  const [names, setNames] = useState(() => new Map());
  const [today] = useState(() => localDay(Date.now()));

  useEffect(() => {
    if (!regions) return undefined;
    let cancelled = false;
    Promise.all(regions.split(",").map(providersIn)).then((lists) => !cancelled && setNames(new Map(lists.flat())));
    return () => {
      cancelled = true;
    };
  }, [regions]);

  return (item) => {
    const card = cards[cardKey({ type: item.media_type, id: item.tmdb_id })];
    const services = (item.detail?.providerIds ?? []).map((id) => names.get(id)).filter(Boolean);
    return {
      title: card?.title ?? (item.media_type === "movie" ? "A movie" : "A show"),
      services: services.join(" and ") || "one of your services",
      today,
      posterPath: card?.poster_path ?? null,
      nsfw: Boolean(card?.nsfw),
    };
  };
}
