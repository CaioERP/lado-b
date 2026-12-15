import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { Surface } from '@/components/ui/surface';
import { getTranslations } from '@/lib/i18n/server';

export default async function GroupLoading() {
  const t = await getTranslations('groups');

  return (
    <SkeletonRegion label={t('loadingDetail')} className="space-y-6">
      <div className="space-y-4">
        <div className="flex min-h-11 items-center">
          <Skeleton className="h-4 w-32" />
        </div>

        <div className="space-y-4">
          <div className="space-y-2.5">
            <Skeleton className="h-8 w-52 max-w-full" />
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center -space-x-2">
                <Skeleton rounded="pill" className="h-7 w-7 ring-2 ring-vinil" />
                <Skeleton rounded="pill" className="h-7 w-7 ring-2 ring-vinil" />
                <Skeleton rounded="pill" className="h-7 w-7 ring-2 ring-vinil" />
                <Skeleton rounded="pill" className="h-7 w-7 ring-2 ring-vinil" />
              </div>
              <Skeleton className="h-4 w-24" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Skeleton rounded="control" className="h-11 w-36" />
            <Skeleton rounded="control" className="h-11 w-32" />
          </div>
        </div>
      </div>

      <Surface className="space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <Skeleton tone="linha" className="h-7 w-28" />
          <Skeleton tone="linha" className="h-4 w-24" />
        </div>

        <div className="flex items-start gap-3.5">
          <Skeleton tone="linha" rounded="cover" className="h-16 w-16 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton tone="linha" className="h-4 w-44 max-w-full" />
            <Skeleton tone="linha" className="h-3.5 w-32 max-w-full" />
            <Skeleton tone="linha" className="h-3.5 w-36 max-w-full" />
          </div>
        </div>

        <div className="space-y-2.5">
          <Skeleton tone="linha" className="h-4 w-36" />
          <div className="flex flex-wrap gap-2">
            <Skeleton tone="linha" rounded="pill" className="h-9 w-24" />
            <Skeleton tone="linha" rounded="pill" className="h-9 w-28" />
            <Skeleton tone="linha" rounded="pill" className="h-9 w-24" />
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <Skeleton tone="linha" rounded="control" className="h-11 w-24" />
          <Skeleton tone="linha" rounded="control" className="h-11 w-28" />
        </div>
      </Surface>

      <div className="flex items-center gap-4 overflow-hidden border-b border-linha pb-3">
        <Skeleton className="h-5 w-16 shrink-0" />
        <Skeleton className="h-5 w-18 shrink-0" />
        <Skeleton className="h-5 w-20 shrink-0" />
        <Skeleton className="h-5 w-14 shrink-0" />
        <Skeleton className="h-5 w-16 shrink-0" />
      </div>

      <div className="divide-y divide-linha">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Skeleton rounded="cover" className="h-12 w-12 shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-44 max-w-full" />
                <Skeleton className="h-3.5 w-28" />
              </div>
            </div>
            <Skeleton className="h-7 w-10 shrink-0" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
