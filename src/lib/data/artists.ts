import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { fetchDeezerArtist, fetchDeezerArtistAlbums } from '@/lib/catalog/deezer';
import type { DeezerArtistAlbum } from '@/lib/catalog/deezer-types';
import { readArtistCatalog } from '@/lib/data/artist-catalog';
import {
  computeViewerArtistHeaderStats,
  pickArtistStarterAlbum,
  shouldFetchArtistCatalog,
  summarizeArtistFriendAlbums,
  type ArtistDiscographyItem,
  type ArtistFriendAlbumInput,
  type ArtistFriendAlbumSummary,
  type ArtistFriendReviewEntry,
  type ArtistStarterSuggestion,
  type ViewerArtistHeaderStats,
} from '@/lib/domain/artist';
import {
  buildArtistCatalogDiscography,
  type LocalArtistAlbumRecord,
} from '@/lib/domain/artist-catalog';
import { isQueueItemVisible } from '@/lib/domain/listen-queue';
import type { Database } from '@/lib/supabase/database.types';

const DEEZER_ARTIST_ALBUMS_LIMIT = 100;
const MIN_ALBUM_YEAR = 1900;
const MAX_ALBUM_YEAR = 2100;

export interface ArtistHeaderInfo {
  id: number;
  name: string | null;
  pictureUrl: string | null;
}

export interface ArtistMetadataInfo {
  name: string | null;
  notFound: boolean;
}

export interface ArtistCatalogFetchInput {
  deezerArtistId: number;
  artistName: string | null;
  deezerAlbums: DeezerArtistAlbum[];
}

export interface ArtistPageData {
  artist: ArtistHeaderInfo;
  viewerStats: ViewerArtistHeaderStats | null;
  starter: ArtistStarterSuggestion | null;
  friendAlbums: ArtistFriendAlbumSummary[];
  discography: ArtistDiscographyItem[];
  hasCatalogTypes: boolean;
  isCatalogPending: boolean;
  deezerAlbumsFailed: boolean;
  catalogFetchInput: ArtistCatalogFetchInput | null;
}

function normalizeOriginalYear(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return null;
  }
  if (value < MIN_ALBUM_YEAR || value > MAX_ALBUM_YEAR) {
    return null;
  }
  return value;
}

const getCachedDeezerArtist = cache((artistId: number) => fetchDeezerArtist(artistId));

const getLocalAlbumsByArtistId = cache(
  async (supabase: SupabaseClient<Database>, artistId: number) => {
    const { data, error } = await supabase
      .from('albums')
      .select('id, deezer_id, deezer_artist_id, title, artist, year, original_year, cover_url')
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
 * Loads the complete artist page dataset, memoized per request with `React.cache` so the main
 * page and `@rail/artista/[id]` share the exact same queries and computation.
 *
 * - All reviews and queue items are read strictly through the viewer's RLS-scoped client.
 * - Deezer release years are never surfaced as displayed years; only MusicBrainz artist
 *   catalog years or `albums.original_year` are shown.
 */
export const getArtistPageData = cache(
  async (
    supabase: SupabaseClient<Database>,
    artistId: number,
    viewerId: string,
  ): Promise<ArtistPageData | null> => {
    const [artistRes, albumsRes, localAlbumsByArtist, catalogRead] = await Promise.all([
      getCachedDeezerArtist(artistId),
      fetchDeezerArtistAlbums(artistId, DEEZER_ARTIST_ALBUMS_LIMIT),
      getLocalAlbumsByArtistId(supabase, artistId),
      readArtistCatalog(supabase, artistId),
    ]);

    if (!artistRes.ok && artistRes.reason === 'not_found' && localAlbumsByArtist.length === 0) {
      return null;
    }

    const deezerAlbums = albumsRes.ok ? albumsRes.data : [];
    const artistName = artistRes.ok
      ? artistRes.data.name
      : localAlbumsByArtist.length > 0
        ? localAlbumsByArtist[0]!.artist
        : null;
    const pictureUrl = artistRes.ok ? artistRes.data.pictureUrl : null;

    // Also include legacy local rows matched by Deezer album ID when `deezer_artist_id` is null.
    const localById = new Map(localAlbumsByArtist.map((row) => [row.id, row]));
    const knownDeezerIds = new Set(localAlbumsByArtist.map((row) => row.deezer_id));
    const missingDeezerIds = Array.from(
      new Set(
        deezerAlbums
          .filter(
            (album) =>
              album.recordType.trim().toLowerCase() === 'album' && !knownDeezerIds.has(album.id),
          )
          .map((album) => album.id),
      ),
    );

    if (missingDeezerIds.length > 0) {
      const { data: extraLocalRows } = await supabase
        .from('albums')
        .select('id, deezer_id, deezer_artist_id, title, artist, year, original_year, cover_url')
        .in('deezer_id', missingDeezerIds);

      for (const row of extraLocalRows ?? []) {
        if (
          (row.deezer_artist_id === null || row.deezer_artist_id === artistId) &&
          !localById.has(row.id)
        ) {
          localById.set(row.id, row);
        }
      }
    }

    const localAlbums = Array.from(localById.values());
    const localAlbumIds = localAlbums.map((album) => album.id);

    // Wave 2: RLS-scoped reviews (with author profile) and viewer's listen queue.
    const [reviewsRes, queueRes] = await Promise.all([
      localAlbumIds.length > 0
        ? supabase
            .from('reviews')
            .select(
              'id, user_id, album_id, score, created_at, author:profiles!reviews_user_id_fkey(id, username, display_name, avatar_url, avatar_color)',
            )
            .in('album_id', localAlbumIds)
        : Promise.resolve({ data: [], error: null }),
      localAlbumIds.length > 0
        ? supabase
            .from('listen_queue')
            .select('album_id, added_at')
            .eq('user_id', viewerId)
            .in('album_id', localAlbumIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const viewerReviewByAlbumId = new Map<string, { score: number; createdAt: string }>();
    const friendReviewsByAlbumId = new Map<string, ArtistFriendReviewEntry[]>();

    for (const row of reviewsRes.data ?? []) {
      const numericScore = Number(row.score);
      if (!Number.isFinite(numericScore)) {
        continue;
      }

      if (row.user_id === viewerId) {
        viewerReviewByAlbumId.set(row.album_id, {
          score: numericScore,
          createdAt: row.created_at,
        });
        continue;
      }

      if (!row.author || !row.author.username) {
        continue;
      }

      const list = friendReviewsByAlbumId.get(row.album_id) ?? [];
      list.push({
        id: row.author.id,
        username: row.author.username,
        displayName: row.author.display_name || row.author.username,
        avatarUrl: row.author.avatar_url,
        avatarColor: row.author.avatar_color,
        score: numericScore,
        createdAt: row.created_at,
      });
      friendReviewsByAlbumId.set(row.album_id, list);
    }

    const visibleQueueAlbumIds = new Set<string>();
    for (const row of queueRes.data ?? []) {
      const viewerReview = viewerReviewByAlbumId.get(row.album_id);
      if (isQueueItemVisible(row.added_at, viewerReview?.createdAt ?? null)) {
        visibleQueueAlbumIds.add(row.album_id);
      }
    }

    const localRecords: LocalArtistAlbumRecord[] = localAlbums.map((album) => {
      const viewerReview = viewerReviewByAlbumId.get(album.id);
      const friendList = friendReviewsByAlbumId.get(album.id) ?? [];
      return {
        id: album.id,
        deezerId: album.deezer_id,
        title: album.title,
        coverUrl: album.cover_url,
        originalYear: normalizeOriginalYear(album.original_year),
        deezerYear: album.year,
        hasVisibleReviews: friendList.length > 0 || viewerReview !== undefined,
        viewerScore: viewerReview?.score ?? null,
        inQueue: visibleQueueAlbumIds.has(album.id),
      };
    });

    const catalog = catalogRead.catalog;
    const hasCatalogTypes = Boolean(
      catalog && catalog.status === 'ready' && catalog.releases.length > 0,
    );
    const catalogReleases = hasCatalogTypes ? catalog!.releases : null;
    const isCatalogPending =
      catalogRead.ok && albumsRes.ok && (!catalog || catalog.status === 'pending');

    const discography = buildArtistCatalogDiscography(deezerAlbums, localRecords, catalogReleases);

    const discoByLocalId = new Map<string, ArtistDiscographyItem>();
    for (const item of discography) {
      if (item.localAlbumId) {
        discoByLocalId.set(item.localAlbumId, item);
      }
    }

    const friendAlbumInputs: ArtistFriendAlbumInput[] = [];
    for (const local of localRecords) {
      const reviews = friendReviewsByAlbumId.get(local.id) ?? [];
      if (reviews.length === 0) {
        continue;
      }
      const discoMatch = discoByLocalId.get(local.id);
      friendAlbumInputs.push({
        albumId: local.id,
        deezerId: local.deezerId,
        title: discoMatch?.title ?? local.title,
        coverUrl: discoMatch?.coverUrl ?? local.coverUrl,
        year: discoMatch?.year ?? local.originalYear,
        fans: discoMatch?.fans ?? 0,
        inQueue: local.inQueue,
        viewerScore: local.viewerScore,
        reviews,
      });
    }

    const friendAlbums = summarizeArtistFriendAlbums(friendAlbumInputs, viewerId);
    const viewerStats = computeViewerArtistHeaderStats(
      localRecords.map((record) => record.viewerScore),
    );
    const starter = pickArtistStarterAlbum({
      discography,
      friendAlbums,
      hasCatalogTypes,
    });

    const shouldScheduleFetch = catalogRead.ok && albumsRes.ok && shouldFetchArtistCatalog(catalog);

    return {
      artist: {
        id: artistId,
        name: artistName,
        pictureUrl,
      },
      viewerStats,
      starter,
      friendAlbums,
      discography,
      hasCatalogTypes,
      isCatalogPending,
      deezerAlbumsFailed: !albumsRes.ok,
      catalogFetchInput: shouldScheduleFetch
        ? {
            deezerArtistId: artistId,
            artistName,
            deezerAlbums,
          }
        : null,
    };
  },
);
