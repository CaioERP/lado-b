import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function ArtistLoading() {
  const t = await getTranslations('artist');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-6">
      <div className="flex items-center gap-4 sm:gap-5">
        <Skeleton rounded="pill" className="h-20 w-20 shrink-0 sm:h-24 sm:w-24" />
        <div className="flex-1 space-y-2.5">
          <Skeleton className="h-8 w-52 max-w-full" />
          <Skeleton className="h-4 w-40" />
        </div>
      </div>

      <div className="space-y-4 rounded-control border border-linha bg-capa p-5 sm:p-6">
        <Skeleton className="h-5 w-36" />
        <div className="flex items-start gap-4 sm:gap-5">
          <Skeleton rounded="cover" className="h-28 w-28 shrink-0 sm:h-36 sm:w-36" />
          <div className="flex-1 space-y-2.5">
            <Skeleton className="h-6 w-48 max-w-full" />
            <Skeleton className="h-4 w-16" />
            <Skeleton rounded="control" className="h-11 w-32" />
          </div>
        </div>
      </div>

      <div className="space-y-4 border-t border-linha pt-6">
        <Skeleton className="h-5 w-28" />
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <Skeleton rounded="cover" className="aspect-square w-full" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-3 w-12" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}
