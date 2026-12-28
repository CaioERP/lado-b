import { Suspense } from 'react';
import { ArtistFriendsList } from '@/components/artist/artist-friends-list';
import { TrendingRail, TrendingRailSkeleton } from '@/components/trending/trending-rail';
import { getArtistPageData } from '@/lib/data/artists';
import { parseDeezerArtistIdParam } from '@/lib/domain/artist';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { isPhoneRequest } from '@/lib/ui/device-server';

export const dynamic = 'force-dynamic';

interface ArtistRailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ArtistRailPage({ params }: ArtistRailPageProps) {
  const [{ id: rawId }, session, isPhone, locale] = await Promise.all([
    params,
    getSessionIdentity(),
    isPhoneRequest(),
    getLocale(),
  ]);
  if (!session || isPhone) {
    return null;
  }

  const artistId = parseDeezerArtistIdParam(rawId);
  if (!artistId) {
    return null;
  }

  const pageData = await getArtistPageData(session.supabase, artistId, session.user.id);
  if (!pageData || pageData.friendAlbums.length === 0) {
    return (
      <Suspense fallback={<TrendingRailSkeleton />}>
        <TrendingRail supabase={session.supabase} viewerId={session.user.id} />
      </Suspense>
    );
  }

  const t = getTranslator(locale, 'artist');
  const artistName = pageData.artist.name ?? t('metadataFallback');

  return (
    <TranslationsProvider namespaces={['artist']}>
      <ArtistFriendsList
        albums={pageData.friendAlbums}
        artistName={artistName}
        locale={locale}
        variant="rail"
      />
    </TranslationsProvider>
  );
}
