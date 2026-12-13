import Link from 'next/link';

export default function RoundNotFound() {
  return (
    <div className="space-y-4 py-8">
      <h1 className="display-condensed text-headline text-papel">Rodada não encontrada</h1>
      <p className="max-w-[54ch] text-body text-encarte">
        Essa rodada não existe ou você não faz parte do grupo.
      </p>
      <Link
        href="/grupos"
        className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
      >
        Voltar para grupos
      </Link>
    </div>
  );
}
