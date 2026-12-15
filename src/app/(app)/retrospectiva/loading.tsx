import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

const DISTRIBUTION_HEIGHTS = [
  'h-3',
  'h-4',
  'h-5',
  'h-6',
  'h-8',
  'h-11',
  'h-14',
  'h-16',
  'h-20',
  'h-14',
  'h-9',
];

export default async function RetrospectivaLoading() {
  const t = await getTranslations('retrospective');
  return (
    <SkeletonRegion label={t('loadingRetrospective')} className="space-y-8">
      <div className="space-y-4">
        <div className="flex min-h-11 items-center">
          <Skeleton className="h-4 w-36" />
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <Skeleton className="h-8 w-48 max-w-full" />
            <Skeleton className="h-5 w-36" />
          </div>
          <Skeleton rounded="control" className="h-11 w-28 shrink-0" />
        </div>

        <div className="flex items-center gap-5 overflow-hidden border-b border-linha pb-3">
          <Skeleton className="h-5 w-16 shrink-0" />
          <Skeleton className="h-5 w-20 shrink-0" />
          <Skeleton className="h-5 w-14 shrink-0" />
          <Skeleton className="h-5 w-20 shrink-0" />
        </div>
      </div>

      <div className="space-y-5">
        <div className="flex flex-wrap items-baseline gap-x-10 gap-y-4">
          <div className="space-y-2">
            <Skeleton className="h-14 w-20" />
            <Skeleton className="h-4 w-28" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-14 w-24" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-12" />
          </div>
          <div className="grid grid-cols-11 items-end gap-1.5 pt-2 sm:gap-2">
            {DISTRIBUTION_HEIGHTS.map((heightClass, idx) => (
              <div key={idx} className="flex flex-col items-center gap-1.5">
                <div className="flex h-20 w-full items-end">
                  <Skeleton rounded="cover" className={`w-full ${heightClass}`} />
                </div>
                <Skeleton className="h-3 w-3" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-3 border-t border-linha pt-6">
        <Skeleton className="h-6 w-40" />
        <div className="divide-y divide-linha">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Skeleton rounded="cover" className="h-12 w-12 shrink-0" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-4 w-44 max-w-full" />
                  <Skeleton className="h-3.5 w-32" />
                </div>
              </div>
              <Skeleton className="h-8 w-11 shrink-0" />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 border-t border-linha pt-6">
        <Skeleton className="h-6 w-48" />
        <div className="flex items-center justify-between gap-3 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Skeleton rounded="pill" className="h-10 w-10 shrink-0" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-4 w-36 max-w-full" />
              <Skeleton className="h-3.5 w-48 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-8 w-14 shrink-0" />
        </div>
      </div>

      <div className="space-y-3 border-t border-linha pt-6">
        <Skeleton className="h-6 w-40" />
        <div className="divide-y divide-linha">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="flex items-baseline justify-between gap-4 py-3">
              <div className="min-w-0 space-y-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3.5 w-20" />
              </div>
              <Skeleton className="h-3.5 w-16 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}
