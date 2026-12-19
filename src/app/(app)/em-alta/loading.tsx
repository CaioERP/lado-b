import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function EmAltaLoading() {
  const t = await getTranslations('trending');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-6">
      <div className="space-y-2">
        <Skeleton rounded="control" className="h-8 w-32" />
        <Skeleton rounded="control" className="h-5 w-72 max-w-full" />
      </div>

      <Skeleton rounded="control" className="h-11 w-64 max-w-full" />

      <div className="divide-y divide-linha border-t border-linha">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="space-y-3 py-4">
            <div className="flex items-start gap-3">
              <Skeleton className="mt-1 h-5 w-6 shrink-0" />
              <Skeleton rounded="cover" className="h-16 w-16 shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-48 max-w-full" />
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3.5 w-44 max-w-full" />
              </div>
              <Skeleton className="h-7 w-10 shrink-0" />
            </div>
            <div className="flex items-center gap-2 pl-9">
              <Skeleton rounded="pill" className="h-7 w-7" />
              <Skeleton rounded="pill" className="h-7 w-7" />
              <Skeleton rounded="pill" className="h-7 w-7" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
