import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function MatchLoading() {
  const t = await getTranslations('match');
  return (
    <SkeletonRegion label={t('loadingMatch')} className="space-y-8">
      <div className="space-y-4">
        <div className="flex min-h-11 items-center">
          <Skeleton className="h-4 w-32" />
        </div>

        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3.5">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex shrink-0 items-center -space-x-2.5">
                <Skeleton rounded="pill" className="h-10 w-10 ring-2 ring-vinil" />
                <Skeleton rounded="pill" className="h-10 w-10 ring-2 ring-vinil" />
              </div>
              <div className="min-w-0 space-y-2">
                <Skeleton className="h-8 w-48 max-w-full" />
                <Skeleton className="h-3.5 w-24" />
              </div>
            </div>

            <Skeleton rounded="control" className="h-11 w-28 shrink-0" />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
              <Skeleton className="h-16 w-32" />
              <div className="space-y-2">
                <Skeleton rounded="pill" className="h-6 w-28" />
                <Skeleton className="h-4 w-36" />
              </div>
            </div>
            <Skeleton className="h-5 w-72 max-w-full" />
          </div>
        </div>
      </div>

      <div className="space-y-3 border-t border-linha pt-6">
        <Skeleton className="h-6 w-44" />
        <div className="divide-y divide-linha">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Skeleton rounded="cover" className="h-12 w-12 shrink-0" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-40 max-w-full" />
                  <Skeleton className="h-3.5 w-28" />
                </div>
              </div>
              <div className="flex shrink-0 items-baseline gap-4">
                <div className="space-y-1">
                  <Skeleton className="h-6 w-9" />
                  <Skeleton className="h-3 w-8" />
                </div>
                <div className="space-y-1">
                  <Skeleton className="h-6 w-9" />
                  <Skeleton className="h-3 w-10" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 border-t border-linha pt-6">
        <Skeleton className="h-6 w-40" />
        <div className="divide-y divide-linha">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Skeleton rounded="cover" className="h-12 w-12 shrink-0" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-40 max-w-full" />
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-3 w-32" />
                </div>
              </div>
              <div className="flex shrink-0 items-baseline gap-4">
                <div className="space-y-1">
                  <Skeleton className="h-6 w-9" />
                  <Skeleton className="h-3 w-8" />
                </div>
                <div className="space-y-1">
                  <Skeleton className="h-6 w-9" />
                  <Skeleton className="h-3 w-10" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 border-t border-linha pt-6">
        <Skeleton className="h-6 w-40" />
        <div className="divide-y divide-linha">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="space-y-1.5 py-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3.5 w-60 max-w-full" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}
