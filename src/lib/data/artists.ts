import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { fetchDeezerArtist, fetchDeezerArtistAlbums } from '@/lib/catalog/deezer';
import { getViewerMatchesByDeezerIds } from '@/lib/data/albums';
import { resolveAlbumYear } from '@/lib/domain/album';
import {
  buildArtistDiscography,
  computeViewerArtistStats,
  dedupeArtistDeezerAlbums,
  sortArtistLadoBAlbums,
  type ArtistDiscographyAlbum,
  type ArtistLadoBAlbum,
  type ArtistLocalAlbumMatch,
  type ViewerArtistStats,
} from '@/lib/domain/artist';
import type { Database } from '@/lib/supabase/database.types';

const DEEZER_ARTIST_ALBUMS_LIMIT = 100;

export interface ArtistHeaderInfo {
  id: number;
  name: string | null;
  pictureUrl: string | null;
}

export interface ArtistMetadataInfo {
  name: string | null;
  notFound: boolean;
}

export interface ArtistPageData {
  artist: ArtistHeaderInfo;
  ladoBAlbums: ArtistLadoBAlbum[];
  viewerStats: ViewerArtistStats | null;
  discography: ArtistDiscographyAlbum[];
  deezerAlbumsFailed: boolean;
}

const getCachedDeezerArtist = cache((artistId: number) => fetchDeezerArtist(artistId));

const getLocalAlbumsByArtistId = cache(
  async (supabase: SupabaseClient<Database>, artistId: number) => {
    const { data, error } = await supabase
      .from('albums')
      .select('id, deezer_id, title, artist, year, original_year, cover_url')
      .eq('deezer_artist_id', artistId);

    if (error || !data) {
      return [];
    }

    return data;
  },
);

/**
 * Request-memoized artist metadata lookup shared between `generateMetadata` and `ArtistPage`.
 */
export async function getArtistMetadataInfo(
  supabase: SupabaseClient<Database>,
  artistId: number,
): Promise<ArtistMetadataInfo> {
  const [artistRes, localAlbums] = await Promise.all([
    getCachedDeezerArtist(artistId),
    getLocalAlbumsByArtistId(supabase, artistId),
  ]);

  if (artistRes.ok) {
    return { name: artistRes.data.name, notFound: false };
  }

  if (localAlbums.length > 0) {
    return { name: localAlbums[0]!.artist, notFound: false };
  }

  return {
    name: null,
    notFound: artistRes.reason === 'not_found',
  };
}

/**
 * Loads the complete artist page dataset:
 * - Artist profile from Deezer (with fallback to local album artist name if Deezer is unavailable)
 * - Albums on Lado B with >= 1 visible review (respecting RLS via `album_review_stats`) + viewer scores
 * - Viewer's personal stats for this artist
 * - Remaining Deezer discography (albums only, deduplicated, linked to local UUIDs when imported)
 *
 * Returns `null` when Deezer says the artist does not exist AND we have no albums for it.
 */
export async function getArtistPageData(
  supabase: SupabaseClient<Database>,
  artistId: number,
  viewerId: string,
): Promise<ArtistPageData | null> {
  // Wave 1: fetch Deezer artist profile, Deezer artist albums, and local DB albums in parallel.
  const [artistRes, albumsRes, localAlbums] = await Promise.all([
    getCachedDeezerArtist(artistId),
    fetchDeezerArtistAlbums(artistId, DEEZER_ARTIST_ALBUMS_LIMIT),
    getLocalAlbumsByArtistId(supabase, artistId),
  ]);

  if (!artistRes.ok && artistRes.reason === 'not_found' && localAlbums.length === 0) {
    return null;
  }

  const artistName = artistRes.ok
    ? artistRes.data.name
    : localAlbums.length > 0
      ? localAlbums[0]!.artist
      : null;
  const pictureUrl = artistRes.ok ? artistRes.data.pictureUrl : null;

  const localAlbumIds = localAlbums.map((album) => album.id);
  const candidateDeezerAlbums = albumsRes.ok ? dedupeArtistDeezerAlbums(albumsRes.data) : [];
  const candidateDeezerIds = candidateDeezerAlbums.map((album) => album.id);

  // Wave 2: RLS-aware review stats & viewer scores for local albums + local UUID lookup for Deezer discography.
  const [statsRes, viewerReviewsRes, deezerMatches] = await Promise.all([
    localAlbumIds.length > 0
      ? supabase
          .from('album_review_stats')
          .select('album_id, review_count, average_score')
          .in('album_id', localAlbumIds)
      : Promise.resolve({ data: [], error: null }),
    localAlbumIds.length > 0
      ? supabase
          .from('reviews')
          .select('album_id, score')
          .eq('user_id', viewerId)
          .in('album_id', localAlbumIds)
      : Promise.resolve({ data: [], error: null }),
    candidateDeezerIds.length > 0
      ? getViewerMatchesByDeezerIds(supabase, viewerId, candidateDeezerIds)
      : Promise.resolve(new Map()),
  ]);

  const statsByAlbumId = new Map<string, { reviewCount: number; averageScore: number | null }>();
  for (const row of statsRes.data ?? []) {
    if (!row.album_id) {
      continue;
    }
    statsByAlbumId.set(row.album_id, {
      reviewCount: row.review_count ?? 0,
      averageScore:
        row.average_score !== null && row.average_score !== undefined
          ? Number(row.average_score)
          : null,
    });
  }

  const viewerScoreByAlbumId = new Map<string, number>();
  for (const row of viewerReviewsRes.data ?? []) {
    viewerScoreByAlbumId.set(row.album_id, Number(row.score));
  }

  const ladoBAlbumsRaw: ArtistLadoBAlbum[] = [];
  for (const album of localAlbums) {
    const stats = statsByAlbumId.get(album.id);
    const reviewCount = stats?.reviewCount ?? 0;
    if (reviewCount < 1) {
      continue;
    }

    ladoBAlbumsRaw.push({
      id: album.id,
      deezerId: album.deezer_id,
      title: album.title,
      coverUrl: album.cover_url,
      year: resolveAlbumYear(album),
      reviewCount,
      averageScore: stats?.averageScore ?? null,
      viewerScore: viewerScoreByAlbumId.get(album.id) ?? null,
    });
  }

  const ladoBAlbums = sortArtistLadoBAlbums(ladoBAlbumsRaw);
  const viewerStats = computeViewerArtistStats(ladoBAlbums);

  const localMatchesByDeezerId = new Map<number, ArtistLocalAlbumMatch>();
  for (const [deezerId, match] of deezerMatches.entries()) {
    localMatchesByDeezerId.set(deezerId, {
      albumId: match.albumId,
      originalYear: match.originalYear,
    });
  }
  for (const album of localAlbums) {
    if (!localMatchesByDeezerId.has(album.deezer_id)) {
      localMatchesByDeezerId.set(album.deezer_id, {
        albumId: album.id,
        originalYear: resolveAlbumYear(album),
      });
    }
  }

  const discography = albumsRes.ok
    ? buildArtistDiscography(albumsRes.data, ladoBAlbums, localMatchesByDeezerId)
    : [];

  return {
    artist: {
      id: artistId,
      name: artistName,
      pictureUrl,
    },
    ladoBAlbums,
    viewerStats,
    discography,
    deezerAlbumsFailed: !albumsRes.ok,
  };
}
