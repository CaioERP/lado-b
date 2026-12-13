import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { importOrGetAlbumByDeezerId, parseDeezerIdParam } from '@/lib/catalog/import-album';
import { getSessionIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Abrindo disco',
};

interface ImportDeezerAlbumPageProps {
  params: Promise<{ deezerId: string }>;
}

export default async function ImportDeezerAlbumPage({ params }: ImportDeezerAlbumPageProps) {
  const [session, { deezerId: rawDeezerId }] = await Promise.all([getSessionIdentity(), params]);
  if (!session) {
    redirect('/login');
  }

  const deezerId = parseDeezerIdParam(rawDeezerId);

  if (!deezerId) {
    notFound();
  }

  const result = await importOrGetAlbumByDeezerId(deezerId);
  if (result.ok) {
    redirect(`/album/${result.albumId}`);
  }

  if (result.reason === 'not_found') {
    notFound();
  }

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <h1 className="display-condensed text-headline text-papel">
          Não foi possível abrir este disco
        </h1>
        <p role="alert" className="max-w-[60ch] text-body text-atrito">
          {result.message}
        </p>
      </header>

      <div className="flex flex-wrap gap-3">
        <Link
          href={`/album/deezer/${deezerId}`}
          className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
        >
          Tentar novamente
        </Link>
        <Link
          href="/buscar"
          className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
        >
          Voltar para busca
        </Link>
      </div>
    </div>
  );
}
