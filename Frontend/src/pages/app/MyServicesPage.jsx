import AppLayout from "../../layouts/AppLayout.jsx";
import MediaRow from "../../components/home/MediaRow.jsx";
import UpgradePromptToast from "../../components/subscription/UpgradePromptToast.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import JumpIndex from "../../components/ui/JumpIndex.jsx";
import Button from "../../components/ui/Button.jsx";
import { SkeletonPosterRow } from "../../components/ui/Skeleton.jsx";
import { isProTier } from "../../lib/tier.js";
import { usePreferences } from "../../features/preferences/PreferencesContext.jsx";
import { useCurrentUser } from "../../features/profile/CurrentUserContext.jsx";
import { useMyServicesPageData } from "../../features/myServices/hooks/useMyServicesPageData.js";

const HEAD = <PageHead title="My Services" description="Popular, top rated, and suggested titles on your streaming services." path="/my-services" />;

// What the page holds, for someone who cannot see it yet.
const PROMISES = [
  ["Popular", "What people are watching on your services right now."],
  ["Suggested for you", "Picks based on your ratings, only from services you have."],
  ["Top rated", "The best scored titles you can already stream."],
];

function ServicesNotice({ session, message, actions }) {
  return (
    <AppLayout session={session}>
      {HEAD}
      <PageContainer width="wide" className="space-y-6">
        <PageHeader title="My Services" size="lg" className="border-b-2 border-ink pb-4" />
        <p className="max-w-[48ch] text-xl font-bold leading-snug text-white sm:text-2xl">{message}</p>
        <div className="flex flex-wrap gap-2">{actions}</div>
        <dl className="grid gap-x-8 pt-6 sm:grid-cols-3">
          {PROMISES.map(([title, text]) => (
            <div key={title} className="border-t border-border py-3">
              <dt className="font-extrabold text-white">{title}</dt>
              <dd className="mt-1 text-sm text-text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </PageContainer>
    </AppLayout>
  );
}

function MyServicesPage({ session, showAdult }) {
  const { watchProviders, effectiveWatchRegions } = usePreferences();
  const { tier, loading: tierLoading } = useCurrentUser();

  const {
    eligible, isLoading,
    popularItems, hasMorePopular, loadMorePopular, loadingMorePopular,
    topRatedItems, hasMoreTopRated, loadMoreTopRated, loadingMoreTopRated,
    suggestedItems, hasMoreSuggested, loadMoreSuggested, loadingMoreSuggested,
    providerRows, followLimitError, clearFollowLimitError,
  } = useMyServicesPageData(session, showAdult, tier);

  if (tierLoading) {
    return <AppLayout session={session}>{HEAD}<PageContainer width="wide" className="space-y-8"><SkeletonPosterRow /><SkeletonPosterRow /><SkeletonPosterRow /></PageContainer></AppLayout>;
  }

  if (!isProTier(tier)) {
    return (
      <ServicesNotice
        session={session}
        message="My Services is a Pro feature. Pick which streaming services are yours and this page shows what to watch on them."
        actions={<><Button to="/subscription">See plans</Button><Button to="/settings#streaming" variant="secondary">Settings</Button></>}
      />
    );
  }

  if (!watchProviders.length || effectiveWatchRegions.length === 0) {
    return (
      <ServicesNotice
        session={session}
        message="Pick your streaming services. Choose a watch region and your services in Settings, and this page fills up."
        actions={<Button to="/settings#streaming">Go to Settings</Button>}
      />
    );
  }

  // The rows in page order, each with the name used in the index above them.
  const rows = [
    { key: "popular", name: "Popular", items: popularItems, hasMore: hasMorePopular, onLoadMore: loadMorePopular, isLoadingMore: loadingMorePopular },
    { key: "suggested", name: "Suggested for you", items: suggestedItems, hasMore: hasMoreSuggested, onLoadMore: loadMoreSuggested, isLoadingMore: loadingMoreSuggested },
    { key: "top-rated", name: "Top rated", items: topRatedItems, hasMore: hasMoreTopRated, onLoadMore: loadMoreTopRated, isLoadingMore: loadingMoreTopRated },
    ...providerRows.map((row) => ({ ...row, key: `provider-${row.providerId}`, name: row.providerName, title: `Popular on ${row.providerName}` })),
  ].filter((row) => row.items.length > 0);
  const isReady = !isLoading && eligible;

  return (
    <AppLayout session={session}>
      {HEAD}
      {followLimitError && <UpgradePromptToast message={followLimitError} onDismiss={clearFollowLimitError} session={session} />}
      <PageContainer width="wide" className="space-y-8">
        <PageHeader
          title="My Services"
          size="lg"
          actions={<Button to="/settings#streaming" variant="outline" size="sm">Edit services</Button>}
          className="border-b-2 border-ink pb-2"
        >
          <JumpIndex label="Rows" entries={isReady ? rows.map(({ key, name }) => ({ id: key, name })) : []} />
        </PageHeader>
        {!isReady ? (
          <><SkeletonPosterRow /><SkeletonPosterRow /><SkeletonPosterRow /></>
        ) : (
          rows.map((row) => (
            <div key={row.key} id={row.key} className="scroll-mt-20">
              <MediaRow rowKey={row.key} title={row.title ?? row.name} items={row.items} session={session} hasMore={row.hasMore} onLoadMore={row.onLoadMore} isLoadingMore={row.isLoadingMore} />
            </div>
          ))
        )}
      </PageContainer>
    </AppLayout>
  );
}

export default MyServicesPage;
