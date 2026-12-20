import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function NotificationsLoading() {
  const t = await getTranslations('notifications');

  return (
    <SkeletonRegion label={t('loading')} className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton rounded="control" className="h-11 w-11 shrink-0" />
      </div>

      <div className="space-y-3 xl:hidden">
        <Skeleton className="h-5 w-24" />
        <div className="divide-y divide-linha rounded-control border border-linha bg-capa">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="h-10 w-10 shrink-0 rounded-cover" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-4 w-56 max-w-full" />
              </div>
              <Skeleton rounded="control" className="h-11 w-24 shrink-0" />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-4 w-28" />
        </div>

        <div className="space-y-7">
          <div className="space-y-2">
            <Skeleton className="h-4 w-16" />
            <div className="divide-y divide-linha">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex min-h-14 items-start gap-3 py-3.5">
                  <Skeleton rounded="pill" className="h-10 w-10 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-64 max-w-full" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Skeleton className="h-4 w-24" />
            <div className="divide-y divide-linha">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="flex min-h-14 items-start gap-3 py-3.5">
                  <Skeleton rounded="pill" className="h-10 w-10 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-60 max-w-full" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}
