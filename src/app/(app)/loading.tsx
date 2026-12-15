'use client';

import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { useTranslations } from '@/lib/i18n/client';

export default function HomeLoading() {
  const t = useTranslations('common');

  return (
    <SkeletonRegion label={t('loadingHome')} className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <Skeleton rounded="pill" className="h-10 w-10 shrink-0" />
          <div className="min-w-0 space-y-2">
            <Skeleton className="h-8 w-40 max-w-full" />
            <Skeleton className="h-3.5 w-24" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Skeleton rounded="control" className="h-11 w-28" />
          <Skeleton rounded="control" className="h-11 w-32" />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-6 w-52 max-w-full" />
          <Skeleton className="h-4 w-16 shrink-0" />
        </div>

        <div className="divide-y divide-linha">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Skeleton rounded="cover" className="h-12 w-12 shrink-0" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-40 max-w-full" />
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-3.5 w-48 max-w-full" />
                </div>
              </div>
              <Skeleton rounded="control" className="h-11 w-24 shrink-0" />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-5 border-b border-linha pb-3">
          <Skeleton className="h-5 w-12" />
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-5 w-20" />
        </div>

        <div className="divide-y divide-linha">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="space-y-2.5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <Skeleton rounded="pill" className="mt-0.5 h-7 w-7 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-56 max-w-full" />
                    <div className="flex items-center gap-2.5">
                      <Skeleton rounded="cover" className="h-12 w-12 shrink-0" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Skeleton className="h-3.5 w-32 max-w-full" />
                        <Skeleton className="h-3 w-20" />
                      </div>
                    </div>
                  </div>
                </div>
                <Skeleton className="h-8 w-11 shrink-0" />
              </div>
              <Skeleton className="ml-10 h-3.5 w-64 max-w-[calc(100%-2.5rem)]" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}
