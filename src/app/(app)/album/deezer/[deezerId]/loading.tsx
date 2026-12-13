export default function ImportDeezerAlbumLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando disco do Deezer">
      <div className="flex items-start gap-4">
        <div className="h-32 w-32 shrink-0 animate-pulse rounded-cover bg-capa sm:h-40 sm:w-40" />
        <div className="flex-1 space-y-2.5 pt-1">
          <div className="h-7 w-52 max-w-full animate-pulse rounded bg-capa" />
          <div className="h-5 w-36 animate-pulse rounded bg-capa" />
          <div className="h-4 w-20 animate-pulse rounded bg-capa" />
        </div>
      </div>
      <p className="text-caption text-encarte">Buscando dados e faixas do disco…</p>
    </div>
  );
}
