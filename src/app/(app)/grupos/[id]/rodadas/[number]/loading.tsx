import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function RoundLoading() {
  const t = await getTranslations('rounds');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-6">
      <div className="space-y-4">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-11 w-11" />
        </div>

        <div className="flex items-start gap-4">
          <Skeleton rounded="cover" className="h-24 w-24 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-7 w-48 max-w-full" />
            <Skeleton className="h-5 w-32 max-w-full" />
            <Skeleton rounded="pill" className="h-5 w-36" />
          </div>
        </div>
      </div>

      <div className="space-y-4 rounded-control border border-linha bg-capa p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <Skeleton tone="linha" className="h-4 w-24" />
            <Skeleton tone="linha" className="h-12 w-20" />
          </div>
          <Skeleton tone="linha" rounded="pill" className="h-8 w-28" />
        </div>
        <Skeleton tone="linha" className="h-14 w-full" />
      </div>

      <div className="space-y-3">
        <Skeleton className="h-4 w-32" />
        <div className="divide-y divide-linha">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="space-y-2.5 py-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Skeleton rounded="pill" className="h-7 w-7 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-32 max-w-full" />
                    <Skeleton className="h-3.5 w-24" />
                  </div>
                </div>
                <Skeleton className="h-8 w-11 shrink-0" />
              </div>
              <Skeleton className="h-4 w-full max-w-md" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}
