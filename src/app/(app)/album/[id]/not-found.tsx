import Link from 'next/link';

export default function AlbumNotFound() {
  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <h1 className="display-condensed text-headline text-papel">Disco não encontrado</h1>
        <p className="max-w-[55ch] text-body text-encarte">
          Esse álbum não existe no catálogo ou o link está incompleto.
        </p>
      </header>

      <Link
        href="/buscar"
        className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
      >
        Buscar discos
      </Link>
    </div>
  );
}
