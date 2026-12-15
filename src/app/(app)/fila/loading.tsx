import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function FilaLoading() {
  const t = await getTranslations('queue');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-6">
      <div className="space-y-2">
        <Skeleton rounded="control" className="h-8 w-20" />
        <Skeleton rounded="control" className="h-5 w-72 max-w-full" />
      </div>
      <div className="divide-y divide-linha border-t border-linha">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-3 py-3">
            <Skeleton rounded="cover" className="h-12 w-12 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-44 max-w-full" />
              <Skeleton className="h-3.5 w-28" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
