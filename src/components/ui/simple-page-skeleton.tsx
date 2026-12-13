import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';

interface SimplePageSkeletonProps {
  label: string;
  /** 'list' renders avatar rows (followers); 'form' renders labelled fields (settings, edit). */
  variant: 'list' | 'form';
}

/**
 * Generic loading state for secondary routes (settings, edit profile, follower lists) so they
 * don't inherit an unrelated parent skeleton such as the home feed.
 */
export function SimplePageSkeleton({ label, variant }: SimplePageSkeletonProps) {
  return (
    <SkeletonRegion label={label} className="space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-8 w-56 max-w-full" />
      </div>

      {variant === 'list' ? (
        <div className="divide-y divide-linha">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-3 py-3.5">
              <Skeleton rounded="pill" className="h-10 w-10 shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-32 max-w-full" />
                <Skeleton className="h-3.5 w-20" />
              </div>
              <Skeleton rounded="control" className="h-9 w-20 shrink-0" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton rounded="control" className="h-11 w-full" />
            </div>
          ))}
          <Skeleton rounded="control" className="h-11 w-36" />
        </div>
      )}
    </SkeletonRegion>
  );
}
