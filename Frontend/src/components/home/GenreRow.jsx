import { useEffect, useRef } from "react";
import MediaRow from "./MediaRow.jsx";
import { SkeletonPosterRow } from "../ui/Skeleton.jsx";
import SectionTitle from "../ui/SectionTitle.jsx";

// How far ahead of the screen a row starts loading.
const LOAD_AHEAD = "400px 0px";

// One genre's posters, fetched only when the reader gets near: asking TMDB for
// every genre at once would cost a request per row on each visit.
function GenreRow({ id, genre, session }) {
  const rowRef = useRef(null);
  const { isLoaded, load, genreName, items, hasMore, onLoadMore, isLoadingMore } = genre;

  useEffect(() => {
    if (isLoaded) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && load(), { rootMargin: LOAD_AHEAD });
    observer.observe(rowRef.current);
    return () => observer.disconnect();
  }, [isLoaded, load]);

  return (
    <div ref={rowRef} id={id} className="scroll-mt-20">
      {isLoaded ? (
        <MediaRow rowKey={id} title={genreName} items={items} session={session} hasMore={hasMore} onLoadMore={onLoadMore} isLoadingMore={isLoadingMore} />
      ) : (
        <>
          <SectionTitle size="lg">{genreName}</SectionTitle>
          <SkeletonPosterRow title={false} />
        </>
      )}
    </div>
  );
}

export default GenreRow;
