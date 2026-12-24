import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function GroupRetrospectivaLoading() {
  const t = await getTranslations('groups');
  return (
    <SkeletonRegion label={t('loadingRetro')} className="space-y-8">
      <div className="space-y-4">
        <div className="flex min-h-11 items-center">
          <Skeleton className="h-4 w-36" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-8 w-40 max-w-full" />
          <Skeleton rounded="control" className="h-11 w-28 shrink-0" />
        </div>

        <div className="flex items-center gap-5 overflow-hidden border-b border-linha pb-3">
          <Skeleton className="h-5 w-16 shrink-0" />
          <Skeleton className="h-5 w-14 shrink-0" />
          <Skeleton className="h-5 w-12 shrink-0" />
          <Skeleton className="h-5 w-20 shrink-0" />
        </div>

        <div className="flex items-center justify-between border-b border-linha pb-2">
          <Skeleton rounded="control" className="h-11 w-11" />
          <Skeleton className="h-4 w-24" />
          <Skeleton rounded="control" className="h-11 w-11" />
        </div>
      </div>

      <Skeleton className="h-6 w-80 max-w-full" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] sm:items-center sm:gap-6">
        <Skeleton rounded="cover" className="aspect-square w-full" />
        <div className="flex items-end justify-between gap-4 sm:block sm:space-y-4">
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-8 w-48 max-w-full" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="h-14 w-16 shrink-0" />
        </div>
      </div>

      <div className="space-y-4 border-t border-linha pt-6">
        <Skeleton className="h-6 w-44" />
        <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <Skeleton rounded="cover" className="aspect-square w-full" />
              <Skeleton className="h-5 w-10" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}
