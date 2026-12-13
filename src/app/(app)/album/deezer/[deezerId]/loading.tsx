import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';

export default function ImportDeezerAlbumLoading() {
  return (
    <SkeletonRegion label="Carregando disco do Deezer" className="space-y-6">
      <div className="flex items-start gap-4">
        <Skeleton rounded="cover" className="h-32 w-32 shrink-0 sm:h-40 sm:w-40" />
        <div className="flex-1 space-y-2.5 pt-1">
          <Skeleton className="h-7 w-52 max-w-full" />
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-4 w-20" />
        </div>
      </div>
      <p className="text-caption text-encarte">Buscando dados e faixas do disco…</p>
    </SkeletonRegion>
  );
}
