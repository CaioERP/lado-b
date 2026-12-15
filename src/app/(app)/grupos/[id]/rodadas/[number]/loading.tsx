import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function RoundLoading() {
  const t = await getTranslations('rounds');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-8">
      <div className="space-y-3">
        <div className="flex min-h-11 items-center">
          <Skeleton className="h-4 w-36" />
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="h-5 w-40 max-w-full" />
          <Skeleton className="h-4 w-44 max-w-full" />
        </div>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <Skeleton rounded="cover" className="h-32 w-32 shrink-0 sm:h-36 sm:w-36" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-7 w-52 max-w-full" />
          <Skeleton className="h-5 w-36 max-w-full" />
          <Skeleton className="h-4 w-16" />
          <div className="pt-2">
            <Skeleton className="h-4 w-36" />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <Skeleton className="h-6 w-36" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="flex min-h-[11.5rem] flex-col justify-between rounded-control border border-linha bg-capa p-4"
            >
              <div className="flex items-center gap-2.5">
                <Skeleton tone="linha" rounded="pill" className="h-7 w-7 shrink-0" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton tone="linha" className="h-4 w-28 max-w-full" />
                  <Skeleton tone="linha" className="h-3.5 w-20" />
                </div>
              </div>
              <div className="flex items-center justify-between pt-3">
                <Skeleton tone="linha" className="h-4 w-20" />
                <Skeleton tone="linha" className="h-10 w-16" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 border-t border-linha pt-6">
        <Skeleton className="h-6 w-28" />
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
