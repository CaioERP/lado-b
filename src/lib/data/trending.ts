import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { getFollowingIdSet } from '@/lib/data/profiles';
import { resolveAlbumYear } from '@/lib/domain/album';
import { isQueueItemVisible } from '@/lib/domain/listen-queue';
import {
  pickTrendingReviewers,
  rankTrendingAlbums,
  TRENDING_DEFAULT_LIMIT,
  TRENDING_DEFAULT_REVIEWERS_LIMIT,
  TRENDING_WINDOW_DAYS,
  type RankedTrendingAlbum,
  type TrendingReviewerItem,
  type TrendingReviewInput,
  type TrendingSort,
} from '@/lib/domain/trending';
import type { Database } from '@/lib/supabase/database.types';

const WEEKLY_REVIEWS_LIMIT = 1000;
const HOME_TRENDING_LIMIT = 5;

export interface TrendingPageAlbumItem extends RankedTrendingAlbum {
  viewerScore: number | null;
  inQueue: boolean;
}

export interface TrendingPageReviewerItem extends TrendingReviewerItem {
  isFollowing: boolean;
}

export interface TrendingPageData {
  sort: TrendingSort;
  hasAnyWindowReviews: boolean;
  albums: TrendingPageAlbumItem[];
  reviewers: TrendingPageReviewerItem[];
}

export interface HomeTrendingPreview {
  items: RankedTrendingAlbum[];
}

interface RawTrendingReviewRow {
  id: string;
  user_id: string;
  album_id: string;
  score: number;
  body?: string | null;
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
}

function getWindowSinceIso(nowMs: number = Date.now()): string {
  return new Date(nowMs - TRENDING_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

function mapRawTrendingRows(rows: readonly RawTrendingReviewRow[]): TrendingReviewInput[] {
  const mapped: TrendingReviewInput[] = [];

  for (const row of rows) {
    if (!row.album || !row.author || !row.author.username) {
      continue;
    }

    mapped.push({
      id: row.id,
      userId: row.user_id,
      albumId: row.album_id,
      score: Number(row.score),
      body: row.body ?? null,
      createdAt: row.created_at,
      album: {
        id: row.album.id,
        title: row.album.title,
        artist: row.album.artist,
        year: resolveAlbumYear(row.album),
        coverUrl: row.album.cover_url,
      },
      author: {
        id: row.author.id,
        username: row.author.username,
        displayName: row.author.display_name,
        avatarUrl: row.author.avatar_url,
        avatarColor: row.author.avatar_color,
      },
    });
  }

  return mapped;
}

/**
 * Fetches reviews from the rolling 7-day window strictly through the viewer's RLS-scoped
 * Supabase client so open blind-round reviews hidden by `review_visible_to` are never counted.
 */
async function fetchWeeklyReviews(
  supabase: SupabaseClient<Database>,
  includeBody: boolean,
): Promise<TrendingReviewInput[]> {
  const since = getWindowSinceIso();

  if (includeBody) {
    const { data, error } = await supabase
      .from('reviews')
      .select(
        'id, user_id, album_id, score, body, created_at, author:profiles!reviews_user_id_fkey(id, username, display_name, avatar_url, avatar_color), album:albums!reviews_album_id_fkey(id, title, artist, year, original_year, cover_url)',
      )
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(WEEKLY_REVIEWS_LIMIT);

    if (error || !data) {
      return [];
    }

    return mapRawTrendingRows(data);
  }

  const { data, error } = await supabase
    .from('reviews')
    .select(
      'id, user_id, album_id, score, created_at, author:profiles!reviews_user_id_fkey(id, username, display_name, avatar_url, avatar_color), album:albums!reviews_album_id_fkey(id, title, artist, year, original_year, cover_url)',
    )
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(WEEKLY_REVIEWS_LIMIT);

  if (error || !data) {
    return [];
  }

  return mapRawTrendingRows(data);
}

const TRENDING_REVIEWER_CANDIDATES_LIMIT = 36;

export const getTrendingPageData = cache(async function getTrendingPageData(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  sort: TrendingSort,
): Promise<TrendingPageData> {
  const rows = await fetchWeeklyReviews(supabase, true);

  const rankedAlbums = rankTrendingAlbums(rows, {
    sort,
    limit: TRENDING_DEFAULT_LIMIT,
    viewerId,
  });
  const candidateReviewers = pickTrendingReviewers(
    rows,
    viewerId,
    TRENDING_REVIEWER_CANDIDATES_LIMIT,
  );

  const albumIds = rankedAlbums.map((item) => item.album.id);
  const reviewerIds = candidateReviewers.map((item) => item.author.id);

  const [viewerScoresRes, viewerQueueRes, followingSet] = await Promise.all([
    albumIds.length > 0
      ? supabase
          .from('reviews')
          .select('album_id, score, created_at')
          .eq('user_id', viewerId)
          .in('album_id', albumIds)
      : Promise.resolve({ data: null }),
    albumIds.length > 0
      ? supabase
          .from('listen_queue')
          .select('album_id, added_at')
          .eq('user_id', viewerId)
          .in('album_id', albumIds)
      : Promise.resolve({ data: null }),
    getFollowingIdSet(supabase, viewerId, reviewerIds),
  ]);

  const viewerReviewByAlbum = new Map<string, { score: number; createdAt: string }>();
  for (const row of viewerScoresRes.data ?? []) {
    viewerReviewByAlbum.set(row.album_id, {
      score: Number(row.score),
      createdAt: row.created_at,
    });
  }

  const visibleQueueAlbumIds = new Set<string>();
  for (const row of viewerQueueRes.data ?? []) {
    const viewerReview = viewerReviewByAlbum.get(row.album_id);
    if (isQueueItemVisible(row.added_at, viewerReview?.createdAt ?? null)) {
      visibleQueueAlbumIds.add(row.album_id);
    }
  }

  const albums: TrendingPageAlbumItem[] = rankedAlbums.map((item) => {
    const viewerReview = viewerReviewByAlbum.get(item.album.id);
    return {
      ...item,
      viewerScore: viewerReview ? viewerReview.score : null,
      inQueue: visibleQueueAlbumIds.has(item.album.id),
    };
  });

  const reviewers: TrendingPageReviewerItem[] = candidateReviewers
    .filter((item) => !followingSet.has(item.author.id))
    .slice(0, TRENDING_DEFAULT_REVIEWERS_LIMIT)
    .map((item) => ({
      ...item,
      isFollowing: false,
    }));

  return {
    sort,
    hasAnyWindowReviews: rows.length > 0,
    albums,
    reviewers,
  };
});

export async function getHomeTrendingPreview(
  supabase: SupabaseClient<Database>,
  viewerId: string,
): Promise<HomeTrendingPreview> {
  const rows = await fetchWeeklyReviews(supabase, false);
  const items = rankTrendingAlbums(rows, {
    sort: 'avaliados',
    limit: HOME_TRENDING_LIMIT,
    viewerId,
  });

  return { items };
}

const RAIL_ALBUMS_LIMIT = 5;
const RAIL_PEOPLE_LIMIT = 3;

export interface TrendingRailData {
  albums: RankedTrendingAlbum[];
  /** Active reviewers this week the viewer does not follow yet ("Quem seguir"). */
  people: TrendingReviewerItem[];
}

/**
 * Desktop right rail: top albums of the week plus active reviewers to follow.
 * Request-memoized: the home rail and the default rail both render on the server.
 */
export const getTrendingRailData = cache(async function getTrendingRailData(
  supabase: SupabaseClient<Database>,
  viewerId: string,
): Promise<TrendingRailData> {
  const rows = await fetchWeeklyReviews(supabase, false);
  const albums = rankTrendingAlbums(rows, {
    sort: 'avaliados',
    limit: RAIL_ALBUMS_LIMIT,
    viewerId,
  });
  const candidates = pickTrendingReviewers(rows, viewerId, TRENDING_DEFAULT_REVIEWERS_LIMIT * 2);
  const followingSet = await getFollowingIdSet(
    supabase,
    viewerId,
    candidates.map((item) => item.author.id),
  );
  const people = candidates
    .filter((item) => !followingSet.has(item.author.id))
    .slice(0, RAIL_PEOPLE_LIMIT);

  return { albums, people };
});
