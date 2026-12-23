import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function MatchLoading() {
  const t = await getTranslations('match');
  return (
    <SkeletonRegion label={t('loadingMatch')} className="space-y-8">
      <div className="space-y-4">
        <div className="flex min-h-11 items-center">
          <Skeleton className="h-4 w-24" />
        </div>

        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3.5">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex shrink-0 items-center -space-x-2.5">
                <Skeleton rounded="pill" className="h-10 w-10 ring-2 ring-vinil" />
                <Skeleton rounded="pill" className="h-10 w-10 ring-2 ring-vinil" />
              </div>
              <Skeleton className="h-8 w-44 max-w-full" />
            </div>

            <Skeleton rounded="control" className="h-11 w-28 shrink-0" />
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Skeleton className="h-14 w-24" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-60 max-w-full" />
              <Skeleton className="h-4 w-48 max-w-full" />
            </div>
          </div>
        </div>
      </div>

      {/* Highlight skeleton */}
      <div className="space-y-4 border-t border-linha pt-6">
        <Skeleton className="h-6 w-36" />
        <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[13.5rem_minmax(0,1fr)] sm:gap-6">
          <Skeleton rounded="cover" className="aspect-square w-full" />
          <div className="min-w-0 space-y-3">
            <div className="space-y-1.5">
              <Skeleton className="h-7 w-40 max-w-full" />
              <Skeleton className="h-4 w-28" />
            </div>
            <div className="flex gap-5">
              <div className="space-y-1">
                <Skeleton className="h-8 w-10" />
                <Skeleton className="h-3 w-8" />
              </div>
              <div className="space-y-1">
                <Skeleton className="h-8 w-10" />
                <Skeleton className="h-3 w-12" />
              </div>
            </div>
            <Skeleton className="h-4 w-36" />
          </div>
        </div>
      </div>

      {/* Agreements grid skeleton */}
      <div className="space-y-4 border-t border-linha pt-6">
        <Skeleton className="h-6 w-40" />
        <div className="grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-5 md:gap-x-4">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className={idx >= 3 ? 'hidden space-y-2 md:block' : 'space-y-2'}>
              <Skeleton rounded="cover" className="aspect-square w-full" />
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-4 w-full" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}
