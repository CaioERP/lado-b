import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

const DISTRIBUTION_HEIGHTS = [
  'h-3',
  'h-4',
  'h-5',
  'h-7',
  'h-9',
  'h-12',
  'h-14',
  'h-18',
  'h-20',
  'h-14',
  'h-8',
];

export default async function UserProfileLoading() {
  const t = await getTranslations('profile');
  return (
    <SkeletonRegion label={t('loadingProfile')} className="space-y-8">
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <Skeleton rounded="pill" className="h-14 w-14 shrink-0" />
            <div className="min-w-0 space-y-2">
              <Skeleton className="h-8 w-40 max-w-full" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          </div>

          <Skeleton rounded="control" className="h-11 w-28 shrink-0" />
        </div>

        <div className="space-y-2">
          <Skeleton className="h-4 w-72 max-w-full" />
          <Skeleton className="h-4 w-52 max-w-full" />
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-5 w-24" />
        </div>
      </div>

      <div className="space-y-4 border-t border-linha pt-6">
        <div className="flex items-baseline justify-between gap-2">
          <Skeleton className="h-6 w-16" />
          <Skeleton className="h-4 w-12" />
        </div>

        <div className="grid grid-cols-4 gap-2 sm:gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <Skeleton rounded="cover" className="aspect-square w-full" />
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-4/5" />
                <Skeleton className="h-3 w-3/5" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-5 border-t border-linha pt-6">
        <Skeleton className="h-6 w-28" />

        <div className="flex flex-wrap items-baseline gap-x-10 gap-y-3">
          <div className="space-y-1.5">
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3.5 w-24" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3.5 w-20" />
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
        <Skeleton className="h-6 w-28" />
        <div className="divide-y divide-linha">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Skeleton rounded="cover" className="h-12 w-12 shrink-0" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-44 max-w-full" />
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <Skeleton className="h-8 w-11 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}
