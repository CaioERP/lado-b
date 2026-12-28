import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveAlbumYear } from '@/lib/domain/album';
import { isQueueItemVisible, sumTrackDurations } from '@/lib/domain/listen-queue';
import type { ReviewQuickTag } from '@/lib/domain/review';
import { buildScoreDistribution, type ScoreDistributionSummary } from '@/lib/domain/score';
import type { Database } from '@/lib/supabase/database.types';

export interface ProfileReviewStatsData {
  reviewCount: number;
  averageScore: number | null;
  distribution: ScoreDistributionSummary;
}

export interface ProfileTopAlbumItem {
  position: number;
  albumId: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  score?: number | null;
}

export interface ProfileReviewListItem {
  id: string;
  albumId: string;
  score: number;
  body: string | null;
  favoriteTrackTitle: string | null;
  tags: ReviewQuickTag[];
  createdAt: string;
  album: {
    id: string;
    title: string;
    artist: string;
    year: number | null;
    coverUrl: string | null;
  };
}

export interface ListenQueueItem {
  albumId: string;
  addedAt: string;
  /** The viewer's own score for the album (set when it was rated before being saved again). */
  viewerScore: number | null;
  /** Total length in seconds; null when the album has no tracks or any track has no duration. */
  durationSeconds: number | null;
  recommendedBy: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    avatarColor: string;
    /** Their score for this album, only when RLS lets the viewer see it. */
    score: number | null;
  } | null;
  album: {
    id: string;
    deezerId: number;
    title: string;
    artist: string;
    year: number | null;
    coverUrl: string | null;
    deezerUrl: string | null;
  };
}

export interface ActivityReviewItem {
  id: string;
  score: number;
  body: string | null;
  tags: ReviewQuickTag[];
  createdAt: string;
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    avatarColor: string;
  };
  album: {
    id: string;
    title: string;
    artist: string;
    year: number | null;
    coverUrl: string | null;
  };
}

export interface HomeFeedData {
  viewerReviewCount: number;
  followingCount: number;
  followingActivity: ActivityReviewItem[];
  ownRecentReviews: ActivityReviewItem[];
}

export async function getProfileReviewStats(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<ProfileReviewStatsData> {
  const [statsRes, distRes] = await Promise.all([
    supabase
      .from('profile_review_stats')
      .select('review_count, average_score')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase.from('profile_score_distribution').select('score, review_count').eq('user_id', userId),
  ]);

  const distribution = buildScoreDistribution(
    (distRes.data ?? []).map((row) => ({
      score: Number(row.score),
      count: row.review_count ?? 0,
    })),
  );

  return {
    reviewCount: statsRes.data?.review_count ?? 0,
    averageScore:
      statsRes.data?.average_score !== null && statsRes.data?.average_score !== undefined
        ? Number(statsRes.data.average_score)
        : null,
    distribution,
  };
}

export async function getProfileTopAlbums(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<ProfileTopAlbumItem[]> {
  const { data, error } = await supabase
    .from('profile_top_albums')
    .select(
      'position, album_id, album:albums!profile_top_albums_album_id_fkey(id, title, artist, year, original_year, cover_url)',
    )
    .eq('user_id', userId)
    .order('position', { ascending: true });

  if (error || !data || data.length === 0) {
    return [];
  }

  const albumIds = data.map((row) => row.album?.id).filter((id): id is string => Boolean(id));

  // Fetch the owner's visible scores for pinned albums through the reader's RLS-scoped client
  // so blind-round albums never leak their score.
  const scoreByAlbumId = new Map<string, number>();
  if (albumIds.length > 0) {
    const { data: reviewRows } = await supabase
      .from('reviews')
      .select('album_id, score')
      .eq('user_id', userId)
      .in('album_id', albumIds);

    for (const rev of reviewRows ?? []) {
      scoreByAlbumId.set(rev.album_id, Number(rev.score));
    }
  }

  const items: ProfileTopAlbumItem[] = [];
  for (const row of data) {
    if (!row.album) {
      continue;
    }

    const visibleScore = scoreByAlbumId.get(row.album.id);
    items.push({
      position: row.position,
      albumId: row.album.id,
      title: row.album.title,
      artist: row.album.artist,
      year: resolveAlbumYear(row.album),
      coverUrl: row.album.cover_url,
      score: visibleScore !== undefined ? visibleScore : null,
    });
  }

  return items;
}

export async function getProfileReviews(
  supabase: SupabaseClient<Database>,
  userId: string,
  limit = 20,
): Promise<{ reviews: ProfileReviewListItem[]; hasMore: boolean }> {
  const boundedLimit = Math.min(100, Math.max(1, Math.trunc(limit)));

  const { data, error } = await supabase
    .from('reviews')
    .select(
      'id, album_id, score, body, created_at, album:albums!reviews_album_id_fkey(id, title, artist, year, original_year, cover_url), favorite_track:tracks!reviews_favorite_track_same_album_fkey(title), review_tags(tag)',
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(boundedLimit + 1);

  if (error || !data) {
    return { reviews: [], hasMore: false };
  }

  const hasMore = data.length > boundedLimit;
  const slice = hasMore ? data.slice(0, boundedLimit) : data;

  const reviews: ProfileReviewListItem[] = [];
  for (const row of slice) {
    if (!row.album) {
      continue;
    }

    reviews.push({
      id: row.id,
      albumId: row.album_id,
      score: Number(row.score),
      body: row.body,
      favoriteTrackTitle: row.favorite_track?.title ?? null,
      tags: (row.review_tags ?? []).map((t) => t.tag as ReviewQuickTag),
      createdAt: row.created_at,
      album: {
        id: row.album.id,
        title: row.album.title,
        artist: row.album.artist,
        year: resolveAlbumYear(row.album),
        coverUrl: row.album.cover_url,
      },
    });
  }

  return { reviews, hasMore };
}

export async function getViewerListenQueue(
  supabase: SupabaseClient<Database>,
  viewerId: string,
): Promise<ListenQueueItem[]> {
  const { data, error } = await supabase
    .from('listen_queue')
    .select(
      'album_id, added_at, recommended_by, album:albums!listen_queue_album_id_fkey(id, deezer_id, title, artist, year, original_year, cover_url, deezer_url, tracks!tracks_album_id_fkey(duration_s), reviews!reviews_album_id_fkey(score, user_id, created_at)), recommender:profiles!listen_queue_recommended_by_fkey(id, username, display_name, avatar_url, avatar_color)',
    )
    .eq('user_id', viewerId)
    .eq('album.reviews.user_id', viewerId)
    .order('added_at', { ascending: false });

  if (error || !data || data.length === 0) {
    return [];
  }

  const items: ListenQueueItem[] = [];
  for (const row of data) {
    if (!row.album) {
      continue;
    }

    const viewerReview = Array.isArray(row.album.reviews)
      ? (row.album.reviews.find((rev) => rev.user_id === viewerId) ?? null)
      : null;

    // Albums rated after being queued were heard already (rows left over from before the queue
    // cleaned itself); a rating older than `added_at` means the album was saved again to relisten.
    if (!isQueueItemVisible(row.added_at, viewerReview?.created_at ?? null)) {
      continue;
    }

    items.push({
      albumId: row.album_id,
      addedAt: row.added_at,
      viewerScore: viewerReview ? Number(viewerReview.score) : null,
      durationSeconds: sumTrackDurations((row.album.tracks ?? []).map((track) => track.duration_s)),
      recommendedBy:
        row.recommender && row.recommender.username
          ? {
              id: row.recommender.id,
              username: row.recommender.username,
              displayName: row.recommender.display_name,
              avatarUrl: row.recommender.avatar_url,
              avatarColor: row.recommender.avatar_color,
              score: null,
            }
          : null,
      album: {
        id: row.album.id,
        deezerId: row.album.deezer_id,
        title: row.album.title,
        artist: row.album.artist,
        year: resolveAlbumYear(row.album),
        coverUrl: row.album.cover_url,
        deezerUrl: row.album.deezer_url,
      },
    });
  }

  // The recommender's score comes from `reviews` through the viewer's own client, so RLS (blind
  // rounds, group visibility) decides whether it shows. It is never read with elevated rights.
  const recommenderIds = [
    ...new Set(items.flatMap((item) => (item.recommendedBy ? [item.recommendedBy.id] : []))),
  ];
  if (recommenderIds.length > 0) {
    const { data: recommenderReviews } = await supabase
      .from('reviews')
      .select('user_id, album_id, score')
      .in('user_id', recommenderIds)
      .in(
        'album_id',
        items.map((item) => item.albumId),
      );

    const scores = new Map<string, number>();
    for (const review of recommenderReviews ?? []) {
      scores.set(`${review.user_id}:${review.album_id}`, Number(review.score));
    }
    for (const item of items) {
      if (item.recommendedBy) {
        item.recommendedBy.score = scores.get(`${item.recommendedBy.id}:${item.albumId}`) ?? null;
      }
    }
  }

  return items;
}

export async function getHomeFeedData(
  supabase: SupabaseClient<Database>,
  viewerId: string,
): Promise<HomeFeedData> {
  const [statsRes, followsRes] = await Promise.all([
    supabase
      .from('profile_review_stats')
      .select('review_count')
      .eq('user_id', viewerId)
      .maybeSingle(),
    supabase.from('follows').select('followee_id').eq('follower_id', viewerId),
  ]);

  const viewerReviewCount = statsRes.data?.review_count ?? 0;
  const followeeIds = (followsRes.data ?? []).map((row) => row.followee_id);

  const [activityRes, ownRes] = await Promise.all([
    followeeIds.length > 0
      ? supabase
          .from('reviews')
          .select(
            'id, score, body, created_at, author:profiles!reviews_user_id_fkey(id, username, display_name, avatar_url, avatar_color), album:albums!reviews_album_id_fkey(id, title, artist, year, original_year, cover_url), review_tags(tag)',
          )
          .in('user_id', followeeIds)
          .order('created_at', { ascending: false })
          .limit(20)
      : Promise.resolve({ data: null }),
    viewerReviewCount > 0
      ? supabase
          .from('reviews')
          .select(
            'id, score, body, created_at, author:profiles!reviews_user_id_fkey(id, username, display_name, avatar_url, avatar_color), album:albums!reviews_album_id_fkey(id, title, artist, year, original_year, cover_url), review_tags(tag)',
          )
          .eq('user_id', viewerId)
          .order('created_at', { ascending: false })
          .limit(10)
      : Promise.resolve({ data: null }),
  ]);

  const followingActivity = mapActivityRows(activityRes.data ?? []);
  const ownRecentReviews = followingActivity.length === 0 ? mapActivityRows(ownRes.data ?? []) : [];

  return {
    viewerReviewCount,
    followingCount: followeeIds.length,
    followingActivity,
    ownRecentReviews,
  };
}

interface RawActivityRow {
  id: string;
  score: number;
  body: string | null;
  created_at: string;
  author: {
    id: string;
    username: string | null;
    display_name: string;
    avatar_url: string | null;
    avatar_color: string;
  } | null;
  album: {
    id: string;
    title: string;
    artist: string;
    year: number | null;
    original_year: number | null;
    cover_url: string | null;
  } | null;
  review_tags: { tag: string }[] | null;
}

function mapActivityRows(rows: RawActivityRow[]): ActivityReviewItem[] {
  const items: ActivityReviewItem[] = [];

  for (const row of rows) {
    if (!row.author || !row.author.username || !row.album) {
      continue;
    }

    items.push({
      id: row.id,
      score: Number(row.score),
      body: row.body,
      tags: (row.review_tags ?? []).map((t) => t.tag as ReviewQuickTag),
      createdAt: row.created_at,
      author: {
        id: row.author.id,
        username: row.author.username,
        displayName: row.author.display_name,
        avatarUrl: row.author.avatar_url,
        avatarColor: row.author.avatar_color,
      },
      album: {
        id: row.album.id,
        title: row.album.title,
        artist: row.album.artist,
        year: resolveAlbumYear(row.album),
        coverUrl: row.album.cover_url,
      },
    });
  }

  return items;
}

/** How many albums the viewer has rated (drives the "Avalie 3 discos" onboarding). */
export async function getViewerReviewCount(
  supabase: SupabaseClient<Database>,
  viewerId: string,
): Promise<number> {
  const { data } = await supabase
    .from('profile_review_stats')
    .select('review_count')
    .eq('user_id', viewerId)
    .maybeSingle();
  return data?.review_count ?? 0;
}
