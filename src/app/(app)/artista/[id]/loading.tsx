import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function ArtistLoading() {
  const t = await getTranslations('artist');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-8">
      <div className="flex items-center gap-4 sm:gap-5">
        <Skeleton rounded="pill" className="h-20 w-20 shrink-0 sm:h-24 sm:w-24" />
        <div className="flex-1 space-y-2.5">
          <Skeleton className="h-8 w-52 max-w-full" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>

      <div className="space-y-3 border-t border-linha pt-6">
        <Skeleton className="h-5 w-28" />
        <Skeleton rounded="control" className="h-16 w-full" />
        <Skeleton rounded="control" className="h-16 w-full" />
        <Skeleton rounded="control" className="h-16 w-full" />
      </div>
    </SkeletonRegion>
  );
}
