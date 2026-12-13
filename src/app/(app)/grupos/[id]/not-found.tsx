import Link from 'next/link';

export default function GroupNotFound() {
  return (
    <div className="space-y-5 py-8">
      <div className="space-y-2">
        <h1 className="display-condensed text-headline text-papel">Grupo não encontrado</h1>
        <p className="max-w-[52ch] text-body text-encarte">
          Esse grupo não existe ou você não faz parte dele. Peça um link de convite para quem
          administra o grupo.
        </p>
      </div>

      <Link
        href="/grupos"
        className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
      >
        Voltar para grupos
      </Link>
    </div>
  );
}
