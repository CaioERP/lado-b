import Link from 'next/link';

export default function MatchNotFound() {
  return (
    <div className="space-y-4 py-8">
      <h1 className="display-condensed text-headline text-papel">Perfil não encontrado</h1>
      <p className="max-w-[54ch] text-body text-encarte">
        Não encontramos essa pessoa para comparar gostos. Confira o @username ou busque por amigos.
      </p>
      <div className="flex flex-wrap gap-3 pt-1">
        <Link
          href="/buscar?tipo=pessoas"
          className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
        >
          Buscar pessoas
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
        >
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}
