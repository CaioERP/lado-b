import Link from 'next/link';
import { getSessionIdentity } from '@/lib/supabase/server';

export default async function ProfileNotFound() {
  const identity = await getSessionIdentity();
  const isSignedIn = Boolean(identity);

  return (
    <div className="space-y-6 py-4">
      <div className="space-y-2">
        <h1 className="display-condensed text-headline text-papel">Perfil não encontrado</h1>
        <p className="max-w-[55ch] text-body text-encarte">
          {isSignedIn
            ? 'Não existe nenhuma conta com esse @username no Lado B. Confira se o endereço está certo ou procure pelo nome na busca.'
            : 'Não encontramos um perfil público com esse @username no Lado B. Confira o endereço ou entre para acessar o app.'}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {isSignedIn ? (
          <>
            <Link
              href="/buscar"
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
          </>
        ) : (
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
          >
            Entrar no Lado B
          </Link>
        )}
      </div>
    </div>
  );
}
