import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { importOrGetAlbumByDeezerId, parseDeezerIdParam } from '@/lib/catalog/import-album';
import { encodeTrackHintQuery, parseTrackHintParams } from '@/lib/domain/track-match';
import { getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('album');
  return {
    title: t('metadataOpening'),
  };
}

interface ImportDeezerAlbumPageProps {
  params: Promise<{ deezerId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

export default async function ImportDeezerAlbumPage({
  params,
  searchParams,
}: ImportDeezerAlbumPageProps) {
  const [session, { deezerId: rawDeezerId }, query, t] = await Promise.all([
    getSessionIdentity(),
    params,
    searchParams,
    getTranslations('album'),
  ]);
  if (!session) {
    redirect('/login');
  }

  const deezerId = parseDeezerIdParam(rawDeezerId);

  if (!deezerId) {
    notFound();
  }

  const hint = parseTrackHintParams({
    faixa: firstParam(query.faixa),
    t: firstParam(query.t),
    d: firstParam(query.d),
  });
  const redirectParams = new URLSearchParams(hint ? encodeTrackHintQuery(hint) : '');
  if (firstParam(query.avaliar) === '1') {
    redirectParams.set('avaliar', '1');
  }
  const hintQuery = redirectParams.toString();

  const result = await importOrGetAlbumByDeezerId(deezerId);
  if (result.ok) {
    redirect(hintQuery ? `/album/${result.albumId}?${hintQuery}` : `/album/${result.albumId}`);
  }

  if (result.reason === 'not_found') {
    notFound();
  }

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <h1 className="display-condensed text-headline text-papel">{t('importErrorHeading')}</h1>
        <p role="alert" className="max-w-[60ch] text-body text-atrito">
          {result.message}
        </p>
      </header>

      <div className="flex flex-wrap gap-3">
        <Link
          href={hintQuery ? `/album/deezer/${deezerId}?${hintQuery}` : `/album/deezer/${deezerId}`}
          className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
        >
          {t('importRetryCta')}
        </Link>
        <Link
          href="/buscar"
          className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
        >
          {t('importBackSearchCta')}
        </Link>
      </div>
    </div>
  );
}
