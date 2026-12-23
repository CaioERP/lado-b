import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function EmAltaLoading() {
  const t = await getTranslations('trending');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton rounded="control" className="h-8 w-52 max-w-full" />
      </div>

      <div className="flex flex-wrap gap-2">
        <Skeleton rounded="pill" className="h-11 w-32" />
        <Skeleton rounded="pill" className="h-11 w-28" />
      </div>

      <div className="grid grid-cols-1 gap-4 border-t border-linha pt-5 md:grid-cols-[minmax(0,16.25rem)_minmax(0,1fr)] md:items-start md:gap-6">
        <Skeleton rounded="cover" className="aspect-square w-full" />
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-7 w-48 max-w-full" />
              <Skeleton className="h-4 w-36" />
            </div>
            <Skeleton className="h-9 w-12 shrink-0" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton rounded="pill" className="h-7 w-7" />
            <Skeleton rounded="pill" className="h-7 w-7" />
            <Skeleton rounded="pill" className="h-7 w-7" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="h-12 w-full" />
          <Skeleton rounded="control" className="h-11 w-36" />
        </div>
      </div>

      <div className="divide-y divide-linha border-t border-linha">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 py-3.5">
            <div className="flex flex-1 items-center gap-3">
              <Skeleton rounded="cover" className="h-14 w-14 shrink-0 sm:h-16 sm:w-16" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-44 max-w-full" />
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-10" />
              <Skeleton rounded="pill" className="h-11 w-16" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
