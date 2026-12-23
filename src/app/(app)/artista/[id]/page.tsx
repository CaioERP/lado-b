import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { after } from 'next/server';
import { ArtistDiscography } from '@/components/artist/artist-discography';
import { ArtistFriendsList } from '@/components/artist/artist-friends-list';
import { ArtistStarterCard } from '@/components/artist/artist-starter-card';
import { Avatar } from '@/components/ui/avatar';
import { runArtistCatalogFetch } from '@/lib/data/artist-catalog';
import { getArtistMetadataInfo, getArtistPageData } from '@/lib/data/artists';
import { parseDeezerArtistIdParam } from '@/lib/domain/artist';
import { formatAverageScore } from '@/lib/domain/score';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface ArtistPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: ArtistPageProps): Promise<Metadata> {
  const [{ id: rawId }, session, t] = await Promise.all([
    params,
    getSessionIdentity(),
    getTranslations('artist'),
  ]);

  const artistId = parseDeezerArtistIdParam(rawId);
  if (!artistId) {
    return { title: t('metadataNotFound') };
  }

  if (!session) {
    return { title: t('metadataFallback') };
  }

  const meta = await getArtistMetadataInfo(session.supabase, artistId);
  if (meta.notFound) {
    return { title: t('metadataNotFound') };
  }

  return {
    title: meta.name ?? t('metadataFallback'),
  };
}

export default async function ArtistPage({ params }: ArtistPageProps) {
  const [session, { id: rawId }, locale] = await Promise.all([
    getSessionIdentity(),
    params,
    getLocale(),
  ]);
  if (!session) {
    redirect('/login');
  }

  const artistId = parseDeezerArtistIdParam(rawId);
  if (!artistId) {
    notFound();
  }

  const pageData = await getArtistPageData(session.supabase, artistId, session.user.id);
  if (!pageData) {
    notFound();
  }

  if (pageData.catalogFetchInput) {
    const fetchInput = pageData.catalogFetchInput;
    after(() => runArtistCatalogFetch(fetchInput));
  }

  const t = getTranslator(locale, 'artist');
  const {
    artist,
    viewerStats,
    starter,
    friendAlbums,
    discography,
    hasCatalogTypes,
    isCatalogPending,
    deezerAlbumsFailed,
  } = pageData;
  const artistName = artist.name ?? t('metadataFallback');

  return (
    <TranslationsProvider namespaces={['artist']}>
      <div className="space-y-6">
        <header className="flex items-center gap-4 sm:gap-5">
          <Avatar
            name={artistName}
            src={artist.pictureUrl}
            size="lg"
            decorative
            className="h-20! w-20! text-title! sm:h-24! sm:w-24!"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="display-condensed text-title text-papel sm:text-headline">
              {artistName}
            </h1>
            {viewerStats ? (
              <p className="text-caption tabular-nums">
                <span className="font-semibold text-agulha">
                  {t('headerHeardCount', { count: viewerStats.ratedCount })}
                </span>
                <span className="text-encarte">
                  {' · '}
                  {t('headerAverage', { score: formatAverageScore(viewerStats.averageScore) })}
                </span>
              </p>
            ) : null}
          </div>
        </header>

        {starter ? (
          <ArtistStarterCard key={artist.id} artistName={artistName} starter={starter} />
        ) : null}

        {friendAlbums.length > 0 ? (
          <div className="xl:hidden">
            <ArtistFriendsList
              albums={friendAlbums}
              artistName={artistName}
              locale={locale}
              variant="main"
            />
          </div>
        ) : null}

        <ArtistDiscography
          artistName={artistName}
          albums={discography}
          hasCatalogTypes={hasCatalogTypes}
          isCatalogPending={isCatalogPending}
          deezerAlbumsFailed={deezerAlbumsFailed}
        />
      </div>
    </TranslationsProvider>
  );
}
