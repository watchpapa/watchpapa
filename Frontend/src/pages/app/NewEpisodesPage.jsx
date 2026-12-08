import ShowListPage from "../../components/home/ShowListPage.jsx";
import { WITH_NEW } from "../../features/home/hooks/useContinueWatching.js";

const EMPTY = { title: "Nothing new right now", description: "A show appears here when you have seen all there was of it and more comes out." };

// Every show you were up to date on that has episodes you have not seen.
function NewEpisodesPage(props) {
  return <ShowListPage {...props} view={WITH_NEW} path="/new-episodes" title="New episodes" subtitle="Shows you were up to date on that have more out since." empty={EMPTY} />;
}

export default NewEpisodesPage;
