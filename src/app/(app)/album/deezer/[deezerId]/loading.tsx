import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function ImportDeezerAlbumLoading() {
  const t = await getTranslations('album');

  return (
    <SkeletonRegion label={t('loadingDeezer')} className="space-y-6">
      <div className="flex items-start gap-4">
        <Skeleton rounded="cover" className="h-32 w-32 shrink-0 sm:h-40 sm:w-40" />
        <div className="flex-1 space-y-2.5 pt-1">
          <Skeleton className="h-7 w-52 max-w-full" />
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-4 w-20" />
        </div>
      </div>
      <p className="text-caption text-encarte">{t('loadingDeezerBody')}</p>
    </SkeletonRegion>
  );
}
