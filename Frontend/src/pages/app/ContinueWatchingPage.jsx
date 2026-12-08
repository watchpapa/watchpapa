import ShowListPage from "../../components/home/ShowListPage.jsx";
import { ALL_WATCHING } from "../../features/home/hooks/useContinueWatching.js";

const EMPTY = { title: "You are not part way through anything", description: "A show appears here once you have logged or rated some of it and there is more to watch." };

// Every show you are part way through, with your progress.
function ContinueWatchingPage(props) {
  return <ShowListPage {...props} view={ALL_WATCHING} path="/continue-watching" title="Continue watching" subtitle="Every show you are part way through, the last watched first." empty={EMPTY} />;
}

export default ContinueWatchingPage;
