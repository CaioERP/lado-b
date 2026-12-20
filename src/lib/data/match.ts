import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { isUuid, type AlbumReviewItem } from '@/lib/data/albums';
import { resolveAlbumYear } from '@/lib/domain/album';
import {
  encodeFeedCursor,
  parseMatchConfidence,
  type FeedCursor,
  type HomeFeedTab,
  type MatchConfidence,
} from '@/lib/domain/match';
import type { ReviewQuickTag } from '@/lib/domain/review';
import type { Database, Json } from '@/lib/supabase/database.types';

export interface MatchSummary {
  commonCount: number;
  sNotas: number | null;
  s: number | null;
  sGenero: number | null;
  finalMatch: number | null;
  confidence: MatchConfidence | null;
  meanAbsDiff: number | null;
  genreAffinityOnly: boolean;
}

export interface MatchAlbumItem {
  albumId: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  scoreU: number;
  scoreV: number;
  d: number;
  absDiff: number;
}

export interface MatchGenreItem {
  genreId: string;
  slug: string;
  name: string;
  source: string;
  affinityU: number;
  affinityV: number;
}

export interface MatchDetails {
  agreements: MatchAlbumItem[];
  clashes: MatchAlbumItem[];
  commonGenres: MatchGenreItem[];
  divergentGenres: MatchGenreItem[];
}

export interface SuggestedCommonAlbum {
  albumId: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  otherScore: number;
}

export interface GenreProfileItem {
  genreId: string;
  slug: string;
  name: string;
  source: string;
  affinity: number;
  albumCount: number;
  avgScore: number;
}

export interface GroupMatchRankingItem {
  userA: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    avatarColor: string;
  };
  userB: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    avatarColor: string;
  };
  commonCount: number;
  finalMatch: number;
  confidence: MatchConfidence;
  meanAbsDiff: number | null;
}

export interface AlbumGroupRatingItem {
  reviewId: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  score: number;
  body: string | null;
  favoriteTrackTitle: string | null;
  tags: ReviewQuickTag[];
  createdAt: string;
}

export interface AlbumGroupComparisonData {
  groupId: string;
  ratings: AlbumGroupRatingItem[];
  mean: number | null;
  stdDev: number | null;
  ratingCount: number;
  memberCount: number;
}

export interface HomeFeedAuthor {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
}

export interface HomeFeedAlbum {
  id: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
}

export interface HomeFeedGroup {
  id: string;
  name: string;
}

export interface HomeFeedReviewItem {
  kind: 'review';
  id: string;
  reviewId: string;
  score: number;
  body: string | null;
  tags: ReviewQuickTag[];
  createdAt: string;
  author: HomeFeedAuthor;
  album: HomeFeedAlbum;
  group: HomeFeedGroup | null;
}

export interface HomeFeedTracksItem {
  kind: 'tracks';
  id: string;
  createdAt: string;
  author: HomeFeedAuthor;
  album: HomeFeedAlbum;
  group: HomeFeedGroup | null;
  trackCount: number;
  topTrack: {
    title: string;
    score: number;
  };
}

export type HomeFeedItem = HomeFeedReviewItem | HomeFeedTracksItem;

export interface TabbedHomeFeedData {
  viewerReviewCount: number;
  items: HomeFeedItem[];
  hasMore: boolean;
  nextCursor: string | null;
}

function isRecord(value: Json | undefined): value is Record<string, Json | undefined> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseNumber(value: Json | number | null | undefined): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseString(value: Json | undefined): string | null {
  return typeof value === 'string' ? value : null;
}

function parseMatchAlbumsJson(raw: Json | null | undefined): MatchAlbumItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const items: MatchAlbumItem[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) {
      continue;
    }

    const albumId = parseString(entry.album_id);
    const title = parseString(entry.title);
    const artist = parseString(entry.artist);
    const scoreU = parseNumber(entry.score_u);
    const scoreV = parseNumber(entry.score_v);
    const d = parseNumber(entry.d);
    const absDiff = parseNumber(entry.abs_diff);

    if (
      !albumId ||
      !title ||
      !artist ||
      scoreU === null ||
      scoreV === null ||
      d === null ||
      absDiff === null
    ) {
      continue;
    }

    items.push({
      albumId,
      title,
      artist,
      year: parseNumber(entry.year),
      coverUrl: parseString(entry.cover_url),
      scoreU,
      scoreV,
      d,
      absDiff,
    });
  }

  return items;
}

function parseMatchGenresJson(raw: Json | null | undefined): MatchGenreItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const items: MatchGenreItem[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) {
      continue;
    }

    const genreId = parseString(entry.genre_id);
    const slug = parseString(entry.slug);
    const name = parseString(entry.name);
    const source = parseString(entry.source) ?? 'deezer';
    const affinityU = parseNumber(entry.affinity_u);
    const affinityV = parseNumber(entry.affinity_v);

    if (!genreId || !slug || !name || affinityU === null || affinityV === null) {
      continue;
    }

    items.push({
      genreId,
      slug,
      name,
      source,
      affinityU,
      affinityV,
    });
  }

  return items;
}

export async function getMatchSummary(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  targetUserId: string,
): Promise<MatchSummary> {
  const { data, error } = await supabase.rpc('match_between', {
    u: viewerId,
    v: targetUserId,
  });

  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) {
    return {
      commonCount: 0,
      sNotas: null,
      s: null,
      sGenero: null,
      finalMatch: null,
      confidence: null,
      meanAbsDiff: null,
      genreAffinityOnly: false,
    };
  }

  return {
    commonCount: row.common_count ?? 0,
    sNotas: parseNumber(row.s_notas),
    s: parseNumber(row.s),
    sGenero: parseNumber(row.s_genero),
    finalMatch: parseNumber(row.final_match),
    confidence: parseMatchConfidence(row.confidence),
    meanAbsDiff: parseNumber(row.mean_abs_diff),
    genreAffinityOnly: Boolean(row.genre_affinity_only),
  };
}

export async function getMatchDetails(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  targetUserId: string,
): Promise<MatchDetails> {
  const { data, error } = await supabase.rpc('match_details', {
    u: viewerId,
    v: targetUserId,
  });

  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) {
    return {
      agreements: [],
      clashes: [],
      commonGenres: [],
      divergentGenres: [],
    };
  }

  return {
    agreements: parseMatchAlbumsJson(row.agreements),
    clashes: parseMatchAlbumsJson(row.clashes),
    commonGenres: parseMatchGenresJson(row.common_genres),
    divergentGenres: parseMatchGenresJson(row.divergent_genres),
  };
}

/**
 * Finds albums rated by `targetUserId` that `viewerId` has not rated yet, to nudge
 * low-overlap pairs toward unlocking a full match.
 */
export async function getSuggestedCommonAlbums(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  targetUserId: string,
  limit = 3,
): Promise<SuggestedCommonAlbum[]> {
  const [viewerReviewsRes, targetReviewsRes] = await Promise.all([
    supabase.from('reviews').select('album_id').eq('user_id', viewerId),
    supabase
      .from('reviews')
      .select(
        'album_id, score, album:albums!reviews_album_id_fkey(id, title, artist, year, original_year, cover_url)',
      )
      .eq('user_id', targetUserId)
      .order('score', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  if (targetReviewsRes.error || !targetReviewsRes.data) {
    return [];
  }

  const viewerAlbumIds = new Set((viewerReviewsRes.data ?? []).map((row) => row.album_id));
  const suggestions: SuggestedCommonAlbum[] = [];

  for (const row of targetReviewsRes.data) {
    if (viewerAlbumIds.has(row.album_id) || !row.album) {
      continue;
    }

    suggestions.push({
      albumId: row.album.id,
      title: row.album.title,
      artist: row.album.artist,
      year: resolveAlbumYear(row.album),
      coverUrl: row.album.cover_url,
      otherScore: Number(row.score),
    });

    if (suggestions.length >= limit) {
      break;
    }
  }

  return suggestions;
}

export async function getUserGenreProfile(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<GenreProfileItem[]> {
  const { data, error } = await supabase.rpc('genre_profile', {
    target_user_id: userId,
  });

  if (error || !data) {
    return [];
  }

  return data.map((row) => ({
    genreId: row.genre_id,
    slug: row.slug,
    name: row.name,
    source: row.source,
    affinity: Number(row.affinity),
    albumCount: row.album_count,
    avgScore: Number(row.avg_score),
  }));
}

/**
 * Memoized per request: the group page's Ranking tab and the desktop group rail both need it.
 */
export const getGroupMatchRanking = cache(loadGroupMatchRanking);

async function loadGroupMatchRanking(
  supabase: SupabaseClient<Database>,
  groupId: string,
): Promise<GroupMatchRankingItem[]> {
  if (!isUuid(groupId)) {
    return [];
  }

  const { data, error } = await supabase.rpc('group_match_ranking', {
    target_group_id: groupId,
  });

  if (error || !data) {
    return [];
  }

  const items: GroupMatchRankingItem[] = [];
  for (const row of data) {
    const confidence = parseMatchConfidence(row.confidence);
    if (!confidence || row.final_match === null || row.final_match === undefined) {
      continue;
    }

    items.push({
      userA: {
        id: row.user_a_id,
        username: row.user_a_username,
        displayName: row.user_a_display_name,
        avatarUrl: row.user_a_avatar_url,
        avatarColor: row.user_a_avatar_color,
      },
      userB: {
        id: row.user_b_id,
        username: row.user_b_username,
        displayName: row.user_b_display_name,
        avatarUrl: row.user_b_avatar_url,
        avatarColor: row.user_b_avatar_color,
      },
      commonCount: row.common_count,
      finalMatch: Number(row.final_match),
      confidence,
      meanAbsDiff: parseNumber(row.mean_abs_diff),
    });
  }

  return items;
}

/**
 * Derives an `AlbumGroupComparisonData` directly from already-loaded, RLS-filtered album reviews
 * and the selected group's member list, matching `public.album_group_comparison` without an
 * extra database round-trip.
 */
export function buildAlbumGroupComparisonFromReviews(
  groupId: string,
  memberIds: readonly string[],
  memberCount: number,
  visibleReviews: readonly AlbumReviewItem[],
): AlbumGroupComparisonData {
  const memberIdSet = new Set(memberIds);
  const ratings: AlbumGroupRatingItem[] = [];

  for (const review of visibleReviews) {
    if (!memberIdSet.has(review.userId)) {
      continue;
    }

    ratings.push({
      reviewId: review.id,
      userId: review.userId,
      username: review.author.username,
      displayName: review.author.displayName,
      avatarUrl: review.author.avatarUrl,
      avatarColor: review.author.avatarColor,
      score: review.score,
      body: review.body,
      favoriteTrackTitle: review.favoriteTrackTitle,
      tags: [...review.tags].sort(),
      createdAt: review.createdAt,
    });
  }

  if (ratings.length === 0) {
    return {
      groupId,
      ratings: [],
      mean: null,
      stdDev: null,
      ratingCount: 0,
      memberCount,
    };
  }

  ratings.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const timeDiff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    if (Number.isFinite(timeDiff) && timeDiff !== 0) {
      return timeDiff;
    }
    return a.createdAt.localeCompare(b.createdAt);
  });

  const sum = ratings.reduce((acc, item) => acc + item.score, 0);
  const mean = sum / ratings.length;
  const variance =
    ratings.reduce((acc, item) => acc + (item.score - mean) ** 2, 0) / ratings.length;
  const stdDev = Math.sqrt(variance);

  return {
    groupId,
    ratings,
    mean,
    stdDev,
    ratingCount: ratings.length,
    memberCount,
  };
}

export async function getAlbumGroupComparison(
  supabase: SupabaseClient<Database>,
  albumId: string,
  groupId: string,
  fallbackMemberCount = 0,
): Promise<AlbumGroupComparisonData> {
  if (!isUuid(albumId) || !isUuid(groupId)) {
    return {
      groupId,
      ratings: [],
      mean: null,
      stdDev: null,
      ratingCount: 0,
      memberCount: fallbackMemberCount,
    };
  }

  const { data, error } = await supabase.rpc('album_group_comparison', {
    target_album_id: albumId,
    target_group_id: groupId,
  });

  if (error || !data || data.length === 0) {
    return {
      groupId,
      ratings: [],
      mean: null,
      stdDev: null,
      ratingCount: 0,
      memberCount: fallbackMemberCount,
    };
  }

  const first = data[0]!;
  const ratings: AlbumGroupRatingItem[] = data.map((row) => ({
    reviewId: row.review_id,
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    avatarColor: row.avatar_color,
    score: Number(row.score),
    body: row.body,
    favoriteTrackTitle: row.favorite_track_title,
    tags: (row.tags ?? []) as ReviewQuickTag[],
    createdAt: row.created_at,
  }));

  return {
    groupId,
    ratings,
    mean: parseNumber(first.group_mean),
    stdDev: parseNumber(first.group_stddev),
    ratingCount: first.rating_count ?? ratings.length,
    memberCount: first.member_count ?? fallbackMemberCount,
  };
}

export async function getTabbedHomeFeed(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  tab: HomeFeedTab,
  cursor: FeedCursor | null = null,
  pageSize = 30,
): Promise<TabbedHomeFeedData> {
  const boundedLimit = Math.min(50, Math.max(1, Math.trunc(pageSize)));

  const [statsRes, feedRes] = await Promise.all([
    supabase
      .from('profile_review_stats')
      .select('review_count')
      .eq('user_id', viewerId)
      .maybeSingle(),
    supabase.rpc('home_feed', {
      feed_tab: tab,
      page_limit: boundedLimit + 1,
      cursor_created_at: cursor?.createdAt ?? undefined,
      cursor_id: cursor?.id ?? undefined,
    }),
  ]);

  const viewerReviewCount = statsRes.data?.review_count ?? 0;
  const rows = feedRes.data ?? [];
  const hasMore = rows.length > boundedLimit;
  const slice = hasMore ? rows.slice(0, boundedLimit) : rows;

  const items: HomeFeedItem[] = [];
  for (const row of slice) {
    const author: HomeFeedAuthor = {
      id: row.author_id,
      username: row.author_username,
      displayName: row.author_display_name,
      avatarUrl: row.author_avatar_url,
      avatarColor: row.author_avatar_color,
    };
    const album: HomeFeedAlbum = {
      id: row.album_id,
      title: row.album_title,
      artist: row.album_artist,
      year: row.album_year,
      coverUrl: row.album_cover_url,
    };
    const group: HomeFeedGroup | null =
      row.group_id && row.group_name
        ? {
            id: row.group_id,
            name: row.group_name,
          }
        : null;

    if (row.kind === 'tracks') {
      if (
        typeof row.track_count !== 'number' ||
        row.track_count <= 0 ||
        !row.top_track_title ||
        row.top_track_score === null ||
        row.top_track_score === undefined
      ) {
        continue;
      }

      items.push({
        kind: 'tracks',
        id: row.review_id,
        createdAt: row.created_at,
        author,
        album,
        group,
        trackCount: row.track_count,
        topTrack: {
          title: row.top_track_title,
          score: Number(row.top_track_score),
        },
      });
      continue;
    }

    items.push({
      kind: 'review',
      id: row.review_id,
      reviewId: row.review_id,
      score: Number(row.score),
      body: row.body,
      tags: (row.tags ?? []) as ReviewQuickTag[],
      createdAt: row.created_at,
      author,
      album,
      group,
    });
  }

  const last = slice[slice.length - 1];
  const nextCursor =
    hasMore && last
      ? encodeFeedCursor({
          createdAt: last.created_at,
          id: last.review_id,
        })
      : null;

  return {
    viewerReviewCount,
    items,
    hasMore,
    nextCursor,
  };
}
