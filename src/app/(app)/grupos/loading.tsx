import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function GruposLoading() {
  const t = await getTranslations('groups');

  return (
    <SkeletonRegion label={t('loadingList')} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Skeleton className="h-8 w-28" />
        <Skeleton rounded="control" className="h-11 w-36 shrink-0" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="overflow-hidden rounded-control border border-linha bg-capa"
          >
            <Skeleton className="h-24 w-full rounded-none sm:h-20" />
            <div className="space-y-3 p-4">
              <div className="space-y-2.5">
                <Skeleton className="h-3.5 w-4/5" />
                <Skeleton className="h-1.5 w-full" />
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex shrink-0 items-center -space-x-2">
                  <Skeleton rounded="pill" className="h-7 w-7 ring-2 ring-capa" />
                  <Skeleton rounded="pill" className="h-7 w-7 ring-2 ring-capa" />
                  <Skeleton rounded="pill" className="h-7 w-7 ring-2 ring-capa" />
                </div>
                {idx < 2 ? <Skeleton rounded="control" className="h-11 w-24 shrink-0" /> : null}
              </div>
            </div>
          </div>
        ))}
      </div>

      <Skeleton className="h-3.5 w-28" />
    </SkeletonRegion>
  );
}
