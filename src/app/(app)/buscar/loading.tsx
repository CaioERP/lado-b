import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function BuscarLoading() {
  const t = await getTranslations('search');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-6">
      <Skeleton rounded="control" className="h-9 w-28" />
      <Skeleton rounded="control" className="h-11 w-full" />

      <div className="space-y-3 border-t border-linha pt-4">
        <Skeleton className="h-5 w-40" />
        <div className="grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-5 md:gap-x-4">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className={idx >= 3 ? 'hidden space-y-2 md:block' : 'space-y-2'}>
              <Skeleton rounded="cover" className="aspect-square w-full" />
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          ))}
        </div>
      </div>

      <div className="divide-y divide-linha border-t border-linha pt-2">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-3 py-3">
            <Skeleton rounded="cover" className="h-12 w-12 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-48 max-w-full" />
              <Skeleton className="h-3.5 w-32" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
