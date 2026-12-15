import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function DescobrirLoading() {
  const t = await getTranslations('discover');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-6">
      <div className="space-y-2">
        <Skeleton rounded="control" className="h-8 w-36" />
        <Skeleton rounded="control" className="h-5 w-80 max-w-full" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton rounded="control" className="h-11 w-72 max-w-full" />
        <Skeleton rounded="control" className="h-11 w-36" />
      </div>

      <div className="divide-y divide-linha border-t border-linha">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="space-y-3 py-4">
            <div className="flex items-start gap-3.5">
              <Skeleton rounded="cover" className="h-16 w-16 shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-48 max-w-full" />
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3.5 w-64 max-w-full" />
              </div>
            </div>
            <div className="flex gap-2 sm:pl-[4.875rem]">
              <Skeleton rounded="control" className="h-11 w-28" />
              <Skeleton rounded="control" className="h-11 w-28" />
              <Skeleton rounded="control" className="h-11 w-24" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
