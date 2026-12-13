export default function FilaLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando fila">
      <div className="space-y-2">
        <div className="h-8 w-20 animate-pulse rounded-control bg-capa" />
        <div className="h-5 w-72 max-w-full animate-pulse rounded-control bg-capa" />
      </div>
      <div className="divide-y divide-linha border-t border-linha">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-3 py-3">
            <div className="h-12 w-12 shrink-0 animate-pulse rounded-cover bg-capa" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-44 max-w-full animate-pulse rounded bg-capa" />
              <div className="h-3.5 w-28 animate-pulse rounded bg-capa" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
