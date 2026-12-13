export default function AlbumLoading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Carregando disco">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <div className="h-36 w-36 shrink-0 animate-pulse rounded-cover bg-capa sm:h-44 sm:w-44" />
        <div className="flex-1 space-y-2.5">
          <div className="h-8 w-56 max-w-full animate-pulse rounded bg-capa" />
          <div className="h-5 w-40 animate-pulse rounded bg-capa" />
          <div className="h-4 w-20 animate-pulse rounded bg-capa" />
          <div className="h-4 w-24 animate-pulse rounded bg-capa" />
        </div>
      </div>
      <div className="h-56 w-full animate-pulse rounded-control bg-capa" />
    </div>
  );
}
