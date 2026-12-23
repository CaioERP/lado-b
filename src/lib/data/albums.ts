import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { resolveAlbumYear } from '@/lib/domain/album';
import { isQueueItemVisible } from '@/lib/domain/listen-queue';
import type { ReviewQuickTag } from '@/lib/domain/review';
import { summarizeAlbumTrackRatings, type TrackRatingSummary } from '@/lib/domain/track-rating';
import { createCatalogAdminClient } from '@/lib/supabase/admin';
import type { Database, Tables } from '@/lib/supabase/database.types';

export type AlbumRow = Tables<'albums'>;
export type TrackRow = Tables<'tracks'>;

export interface AlbumGenreItem {
  id: string;
  slug: string;
  name: string;
  source: string;
  weight: number;
}

export interface AlbumReviewStats {
  reviewCount: number;
  averageScore: number | null;
}

export interface AlbumReviewItem {
  id: string;
  userId: string;
  albumId: string;
  score: number;
  body: string | null;
  favoriteTrackId: string | null;
  favoriteTrackTitle: string | null;
  tags: ReviewQuickTag[];
  createdAt: string;
  updatedAt: string;
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    avatarColor: string;
  };
}

export interface AlbumPageData {
  album: AlbumRow;
  tracks: TrackRow[];
  trackRatings: Record<string, TrackRatingSummary>;
  genres: AlbumGenreItem[];
  stats: AlbumReviewStats;
  viewerReview: AlbumReviewItem | null;
  otherReviews: AlbumReviewItem[];
  inQueue: boolean;
  pinnedPosition: number | null;
  topAlbumsCount: number;
  pinnedTrackIds: string[];
}

export interface ViewerSearchMatch {
  albumId: string;
  score: number | null;
  originalYear: number | null;
  reviewCreatedAt: string | null;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

/**
 * Batched lookup for album search results: returns local album IDs and the viewer's score (if any)
 * keyed by `deezer_id` in a single PostgREST query (no N+1).
 */
export async function getViewerMatchesByDeezerIds(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  deezerIds: readonly number[],
): Promise<Map<number, ViewerSearchMatch>> {
  const uniqueIds = Array.from(
    new Set(deezerIds.filter((id) => Number.isSafeInteger(id) && id > 0)),
  );
  if (uniqueIds.length === 0) {
    return new Map();
  }

  const { data, error } = await supabase
    .from('albums')
    .select('id, deezer_id, year, original_year, reviews(score, user_id, created_at)')
    .in('deezer_id', uniqueIds)
    .eq('reviews.user_id', viewerId);

  if (error || !data) {
    return new Map();
  }

  const matches = new Map<number, ViewerSearchMatch>();
  for (const row of data) {
    const viewerReview = Array.isArray(row.reviews) ? row.reviews[0] : null;
    matches.set(row.deezer_id, {
      albumId: row.id,
      score: viewerReview ? Number(viewerReview.score) : null,
      originalYear: resolveAlbumYear(row),
      reviewCreatedAt: viewerReview?.created_at ?? null,
    });
  }

  return matches;
}

/**
 * Best-effort backfill of `public.albums.deezer_artist_id` using the catalog admin client.
 * Only updates rows where `deezer_artist_id` is currently null.
 */
export async function backfillAlbumDeezerArtistIds(
  updates: ReadonlyArray<{ albumId: string; deezerArtistId: number }>,
): Promise<void> {
  if (updates.length === 0) {
    return;
  }

  const admin = createCatalogAdminClient();
  if (!admin) {
    return;
  }

  const uniqueByAlbumId = new Map<string, number>();
  for (const item of updates) {
    if (Number.isSafeInteger(item.deezerArtistId) && item.deezerArtistId > 0) {
      uniqueByAlbumId.set(item.albumId, item.deezerArtistId);
    }
  }

  if (uniqueByAlbumId.size === 0) {
    return;
  }

  await Promise.allSettled(
    Array.from(uniqueByAlbumId.entries()).map(([albumId, deezerArtistId]) =>
      admin
        .from('albums')
        .update({ deezer_artist_id: deezerArtistId })
        .eq('id', albumId)
        .is('deezer_artist_id', null),
    ),
  );
}

/**
 * Request-memoized album row lookup shared between `generateMetadata` and `getAlbumPageData`.
 */
export const getAlbumRow = cache(
  async (supabase: SupabaseClient<Database>, albumId: string): Promise<AlbumRow | null> => {
    if (!isUuid(albumId)) {
      return null;
    }

    const { data, error } = await supabase
      .from('albums')
      .select(
        'id, deezer_id, deezer_artist_id, title, artist, year, original_year, musicbrainz_release_group_id, musicbrainz_checked_at, cover_url, track_count, deezer_url, created_at',
      )
      .eq('id', albumId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return data;
  },
);

/**
 * Loads the complete album page dataset (album, tracks, visible track ratings, genres,
 * stats, visible reviews, and viewer flags for queue and Top 4) in a single parallel wave.
 */
export async function getAlbumPageData(
  supabase: SupabaseClient<Database>,
  albumId: string,
  viewerId: string,
): Promise<AlbumPageData | null> {
  if (!isUuid(albumId)) {
    return null;
  }

  const [
    album,
    tracksRes,
    trackRatingsRes,
    genresRes,
    statsRes,
    reviewsRes,
    queueRes,
    topAlbumsRes,
    topTracksRes,
  ] = await Promise.all([
    getAlbumRow(supabase, albumId),
    supabase
      .from('tracks')
      .select('id, album_id, deezer_id, disc_number, position, title, duration_s')
      .eq('album_id', albumId)
      .order('disc_number', { ascending: true })
      .order('position', { ascending: true }),
    supabase.from('track_ratings').select('track_id, user_id, score').eq('album_id', albumId),
    supabase
      .from('album_genres')
      .select('weight, genre:genres!album_genres_genre_id_fkey(id, slug, name, source)')
      .eq('album_id', albumId)
      .order('weight', { ascending: false }),
    supabase
      .from('album_review_stats')
      .select('review_count, average_score')
      .eq('album_id', albumId)
      .maybeSingle(),
    supabase
      .from('reviews')
      .select(
        'id, user_id, album_id, score, body, favorite_track_id, created_at, updated_at, author:profiles!reviews_user_id_fkey(id, username, display_name, avatar_url, avatar_color), favorite_track:tracks!reviews_favorite_track_same_album_fkey(id, title), review_tags(tag)',
      )
      .eq('album_id', albumId)
      .order('created_at', { ascending: false }),
    supabase
      .from('listen_queue')
      .select('album_id, added_at')
      .eq('user_id', viewerId)
      .eq('album_id', albumId)
      .maybeSingle(),
    supabase
      .from('profile_top_albums')
      .select('album_id, position')
      .eq('user_id', viewerId)
      .order('position', { ascending: true }),
    supabase
      .from('profile_top_tracks')
      .select('track_id')
      .eq('user_id', viewerId)
      .eq('album_id', albumId),
  ]);

  if (!album) {
    return null;
  }

  const trackRatings = summarizeAlbumTrackRatings(
    (trackRatingsRes.data ?? []).map((row) => ({
      trackId: row.track_id,
      userId: row.user_id,
      score: Number(row.score),
    })),
    viewerId,
  );

  const genres: AlbumGenreItem[] = [];
  for (const row of genresRes.data ?? []) {
    if (row.genre) {
      genres.push({
        id: row.genre.id,
        slug: row.genre.slug,
        name: row.genre.name,
        source: row.genre.source,
        weight: Number(row.weight),
      });
    }
  }

  let viewerReview: AlbumReviewItem | null = null;
  const otherReviews: AlbumReviewItem[] = [];

  for (const row of reviewsRes.data ?? []) {
    if (!row.author || !row.author.username) {
      continue;
    }

    const tags = (row.review_tags ?? []).map((t) => t.tag as ReviewQuickTag);
    const mapped: AlbumReviewItem = {
      id: row.id,
      userId: row.user_id,
      albumId: row.album_id,
      score: Number(row.score),
      body: row.body,
      favoriteTrackId: row.favorite_track_id,
      favoriteTrackTitle: row.favorite_track?.title ?? null,
      tags,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      author: {
        id: row.author.id,
        username: row.author.username,
        displayName: row.author.display_name,
        avatarUrl: row.author.avatar_url,
        avatarColor: row.author.avatar_color,
      },
    };

    if (row.user_id === viewerId) {
      viewerReview = mapped;
    } else {
      otherReviews.push(mapped);
    }
  }

  const topAlbums = topAlbumsRes.data ?? [];
  const pinnedEntry = topAlbums.find((item) => item.album_id === albumId) ?? null;

  return {
    album,
    tracks: tracksRes.data ?? [],
    trackRatings,
    genres,
    stats: {
      reviewCount: statsRes.data?.review_count ?? 0,
      averageScore:
        statsRes.data?.average_score !== null && statsRes.data?.average_score !== undefined
          ? Number(statsRes.data.average_score)
          : null,
    },
    viewerReview,
    otherReviews,
    // Same legacy rule as the Fila page, so the button never says "Na sua fila" for a hidden album.
    inQueue:
      queueRes.data !== null &&
      isQueueItemVisible(
        queueRes.data.added_at,
        (reviewsRes.data ?? []).find((row) => row.user_id === viewerId)?.created_at ?? null,
      ),
    pinnedPosition: pinnedEntry ? pinnedEntry.position : null,
    topAlbumsCount: topAlbums.length,
    pinnedTrackIds: (topTracksRes.data ?? []).map((row) => row.track_id),
  };
}

export interface RoundSheetTracks {
  tracks: TrackRow[];
  trackRatings: Record<string, TrackRatingSummary>;
}

/**
 * Tracklist for the blind round rating sheet: the album's tracks plus ONLY the viewer's own
 * track ratings (never other members'), so the blind round leaks no one else's scores.
 */
export async function getRoundSheetTracks(
  supabase: SupabaseClient<Database>,
  albumId: string,
  viewerId: string,
): Promise<RoundSheetTracks> {
  if (!isUuid(albumId)) {
    return { tracks: [], trackRatings: {} };
  }

  const [tracksRes, ratingsRes] = await Promise.all([
    supabase
      .from('tracks')
      .select('id, album_id, deezer_id, disc_number, position, title, duration_s')
      .eq('album_id', albumId)
      .order('disc_number', { ascending: true })
      .order('position', { ascending: true }),
    supabase
      .from('track_ratings')
      .select('track_id, user_id, score')
      .eq('album_id', albumId)
      .eq('user_id', viewerId),
  ]);

  return {
    tracks: tracksRes.data ?? [],
    trackRatings: summarizeAlbumTrackRatings(
      (ratingsRes.data ?? []).map((row) => ({
        trackId: row.track_id,
        userId: row.user_id,
        score: Number(row.score),
      })),
      viewerId,
    ),
  };
}
