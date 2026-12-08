import MediaRow from "./MediaRow.jsx";
import { useContentList } from "../../features/content/hooks/useContent.js";

const toItem = (type) => (card) => ({
  id: card.id,
  type,
  title: card.title,
  posterPath: card.poster_path ?? null,
  nsfw: Boolean(card.nsfw),
  hideType: true,
});

// Something to open before anything has been searched for.
function PopularRows({ session, showAdult }) {
  const movies = useContentList("movies-popular", 1, { includeAdult: showAdult });
  const shows = useContentList("shows-popular", 1, { includeAdult: showAdult });
  const rows = [
    { key: "movies", title: "Popular movies", items: (movies.data?.results ?? []).map(toItem("movie")) },
    { key: "shows", title: "Popular shows", items: (shows.data?.results ?? []).map(toItem("show")) },
  ];

  return rows
    .filter((row) => row.items.length > 0)
    .map((row) => <MediaRow key={row.key} rowKey={row.key} title={row.title} items={row.items} session={session} />);
}

export default PopularRows;
