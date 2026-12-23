import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function FilaLoading() {
  const t = await getTranslations('queue');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <Skeleton rounded="control" className="h-8 w-20" />
          <Skeleton rounded="control" className="h-5 w-16" />
        </div>
        <Skeleton rounded="control" className="h-5 w-44 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-6 border-t border-linha pt-5 md:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="space-y-2">
            <Skeleton rounded="cover" className="aspect-square w-full" />
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
