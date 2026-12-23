import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function DescobrirLoading() {
  const t = await getTranslations('discover');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-28" />
        <div className="flex items-center justify-between gap-3">
          <Skeleton rounded="control" className="h-8 w-36" />
          <Skeleton className="h-4 w-28" />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Skeleton rounded="pill" className="h-11 w-28" />
        <Skeleton rounded="pill" className="h-11 w-28" />
        <Skeleton rounded="pill" className="h-11 w-24" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,16.25rem)_minmax(0,1fr)] md:items-center md:gap-6">
        <Skeleton rounded="cover" className="aspect-square w-full" />
        <div className="space-y-4">
          <div className="space-y-2">
            <Skeleton className="h-7 w-52 max-w-full" />
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-60 max-w-full" />
          </div>
          <div className="space-y-2.5">
            <Skeleton rounded="control" className="h-11 w-full" />
            <div className="grid grid-cols-2 gap-2.5">
              <Skeleton rounded="control" className="h-11 w-full" />
              <Skeleton rounded="control" className="h-11 w-full" />
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3 border-t border-linha pt-5">
        <Skeleton className="h-5 w-56 max-w-full" />
        <div className="grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-4 md:gap-x-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <Skeleton rounded="cover" className="aspect-square w-full" />
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}
