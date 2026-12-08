import { Skeleton } from "../ui/Skeleton.jsx";

// Mirrors DetailPageLayout: still, poster and title over its edge, then the
// activity column beside the content.
function SkeletonDetailPage() {
  return (
    <div className="mx-auto w-full max-w-[1600px]" aria-busy="true" aria-label="Loading">
      <Skeleton className="-mt-5 h-52 rounded-md sm:-mt-6 sm:h-72 lg:h-[400px]" />
      <div className="relative -mt-16 mb-8 flex items-end gap-4 px-3 sm:-mt-32 sm:gap-8 lg:-mt-56">
        <Skeleton className="aspect-[2/3] w-[104px] shrink-0 rounded-md bg-surface-4 xs:w-[120px] sm:w-[170px] lg:w-[240px]" />
        <div className="flex min-w-0 flex-1 flex-col gap-3 pb-1">
          <Skeleton className="h-8 w-2/3 bg-surface-4 sm:h-14" />
          <Skeleton className="h-4 w-1/3 bg-surface-4" />
          <Skeleton className="h-11 w-28 rounded-md bg-surface-4" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Skeleton className="h-56 rounded-md" />
        <div className="space-y-4">
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-64 rounded-md" />
        </div>
      </div>
    </div>
  );
}

export default SkeletonDetailPage;
