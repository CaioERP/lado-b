import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { getArtistMetadataInfo, getArtistPageData } from '@/lib/data/artists';
import { parseDeezerArtistIdParam } from '@/lib/domain/artist';
import { formatScore } from '@/lib/domain/score';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const DISCOGRAPHY_INITIAL_COUNT = 12;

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

  const t = getTranslator(locale, 'artist');
  const { artist, ladoBAlbums, viewerStats, discography, deezerAlbumsFailed } = pageData;
  const artistName = artist.name ?? t('metadataFallback');

  function renderDiscographyRow(album: (typeof discography)[number]) {
    const href = album.localAlbumId
      ? `/album/${album.localAlbumId}`
      : `/album/deezer/${album.deezerId}`;

    return (
      <ListRow
        key={album.deezerId}
        href={href}
        leading={
          <Cover src={album.coverUrl} alt="" size="sm" seed={`${artistName}-${album.title}`} />
        }
      >
        <p className="truncate text-body font-semibold text-papel">{album.title}</p>
        {album.year ? <p className="text-caption tabular-nums text-encarte">{album.year}</p> : null}
      </ListRow>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-4 sm:gap-5">
        <Avatar
          name={artistName}
          src={artist.pictureUrl}
          size="lg"
          className="h-20! w-20! text-title! sm:h-24! sm:w-24!"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="display-condensed text-title text-papel sm:text-headline">{artistName}</h1>
          <p className="text-caption tabular-nums text-encarte">
            {t('albumsOnLadoBCount', { count: ladoBAlbums.length })}
          </p>
        </div>
      </header>

      {ladoBAlbums.length > 0 ? (
        <section
          aria-labelledby="artist-lado-b-heading"
          className="space-y-3 border-t border-linha pt-6"
        >
          <h2 id="artist-lado-b-heading" className="text-sub font-semibold text-papel">
            {t('inLadoBHeading')}
          </h2>

          <List aria-label={t('inLadoBListAria', { artist: artistName })}>
            {ladoBAlbums.map((album) => {
              const reviewCountLabel = t('reviewCountUnit', { count: album.reviewCount });
              const metaText = album.year
                ? `${album.year} · ${reviewCountLabel}`
                : reviewCountLabel;

              return (
                <ListRow
                  key={album.id}
                  href={`/album/${album.id}`}
                  leading={
                    <Cover
                      src={album.coverUrl}
                      alt=""
                      size="sm"
                      seed={`${artistName}-${album.title}`}
                    />
                  }
                  trailing={
                    <div className="flex items-center gap-3.5">
                      {album.viewerScore !== null ? (
                        <div className="flex flex-col items-end">
                          <Score value={album.viewerScore} size="sm" tone="mine" />
                          <span className="text-[0.6875rem] leading-tight text-encarte">
                            {t('yourScoreLabel')}
                          </span>
                        </div>
                      ) : null}
                      <div className="flex flex-col items-end">
                        <Score
                          value={
                            album.averageScore !== null
                              ? Math.round(album.averageScore * 10) / 10
                              : null
                          }
                          size="sm"
                          tone="other"
                        />
                        <span className="text-[0.6875rem] leading-tight text-encarte">
                          {t('averageLabel')}
                        </span>
                      </div>
                    </div>
                  }
                >
                  <p className="truncate text-body font-semibold text-papel">{album.title}</p>
                  <p className="truncate text-caption tabular-nums text-encarte">{metaText}</p>
                </ListRow>
              );
            })}
          </List>
        </section>
      ) : null}

      {viewerStats ? (
        <section
          aria-labelledby="artist-viewer-stats-heading"
          className="space-y-3 border-t border-linha pt-6"
        >
          <h2 id="artist-viewer-stats-heading" className="text-sub font-semibold text-papel">
            {t('youAndArtistHeading', { artist: artistName })}
          </h2>

          <Surface padding="sm">
            <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2 text-caption text-encarte">
              <p className="tabular-nums text-papel">
                {t('viewerRatedCount', { count: viewerStats.ratedCount })}
              </p>

              <p className="inline-flex items-baseline gap-1.5">
                <Score
                  value={Math.round(viewerStats.averageScore * 10) / 10}
                  size="sm"
                  tone="mine"
                />
                <span>{t('viewerAverageLabel')}</span>
              </p>

              <p className="min-w-0">
                <span>{t('viewerTopAlbumLabel')} </span>
                <Link
                  href={`/album/${viewerStats.topAlbum.id}`}
                  className="font-semibold text-papel underline-offset-4 transition-colors hover:text-agulha hover:underline"
                >
                  {viewerStats.topAlbum.title}
                </Link>{' '}
                <span className="tabular-nums text-agulha">
                  ({formatScore(viewerStats.topAlbum.score)})
                </span>
              </p>
            </div>
          </Surface>
        </section>
      ) : null}

      <section
        aria-labelledby="artist-discography-heading"
        className="space-y-3 border-t border-linha pt-6"
      >
        <h2 id="artist-discography-heading" className="text-sub font-semibold text-papel">
          {t('discographyHeading')}
        </h2>

        {deezerAlbumsFailed ? (
          <p role="status" className="max-w-[60ch] text-body text-encarte">
            {t('discographyUnavailable')}
          </p>
        ) : discography.length === 0 ? (
          <p className="max-w-[60ch] text-body text-encarte">
            {ladoBAlbums.length > 0 ? t('discographyAllShown') : t('discographyEmpty')}
          </p>
        ) : (
          <>
            <List aria-label={t('discographyListAria', { artist: artistName })}>
              {discography.slice(0, DISCOGRAPHY_INITIAL_COUNT).map(renderDiscographyRow)}
            </List>

            {/* Long discographies (often 50+ releases) stay one tap away instead of a huge scroll. */}
            {discography.length > DISCOGRAPHY_INITIAL_COUNT ? (
              <details className="group">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha group-open:hidden [&::-webkit-details-marker]:hidden">
                  {t('discographyShowMore', {
                    count: discography.length - DISCOGRAPHY_INITIAL_COUNT,
                  })}
                  <span aria-hidden="true">▾</span>
                </summary>
                <List aria-label={t('discographyMoreListAria', { artist: artistName })}>
                  {discography.slice(DISCOGRAPHY_INITIAL_COUNT).map(renderDiscographyRow)}
                </List>
              </details>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
