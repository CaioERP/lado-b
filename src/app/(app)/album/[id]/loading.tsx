import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function AlbumLoading() {
  const t = await getTranslations('album');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <Skeleton rounded="cover" className="h-36 w-36 shrink-0 sm:h-44 sm:w-44" />
        <div className="flex-1 space-y-2.5">
          <Skeleton className="h-8 w-56 max-w-full" />
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-24" />
        </div>
      </div>
      <Skeleton rounded="control" className="h-56 w-full" />
    </SkeletonRegion>
  );
}
