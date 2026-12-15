import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function GruposLoading() {
  const t = await getTranslations('groups');

  return (
    <SkeletonRegion label={t('loadingList')} className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-5 w-72 max-w-full" />
        </div>
        <Skeleton rounded="control" className="h-11 w-32 shrink-0" />
      </div>

      <div className="divide-y divide-linha border-t border-linha pt-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="flex min-h-11 items-center justify-between gap-3 py-3.5">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-44 max-w-full" />
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3.5 w-28" />
            </div>
            <div className="flex shrink-0 items-center -space-x-2">
              <Skeleton rounded="pill" className="h-7 w-7 ring-2 ring-vinil" />
              <Skeleton rounded="pill" className="h-7 w-7 ring-2 ring-vinil" />
              <Skeleton rounded="pill" className="h-7 w-7 ring-2 ring-vinil" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
