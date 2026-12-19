import { formatAverageScore, isValidScore } from '@/lib/domain/score';

export const TRENDING_WINDOW_DAYS = 7;
export const TRENDING_DEFAULT_LIMIT = 10;
export const TRENDING_MIN_REVIEWS_FOR_SCORE = 2;
export const TRENDING_MAX_REVIEWERS_PER_ALBUM = 5;
export const TRENDING_DEFAULT_REVIEWERS_LIMIT = 6;
export const TRENDING_FEATURED_PREFERRED_MIN_LENGTH = 20;

export const TRENDING_SORTS = ['avaliados', 'nota'] as const;
export type TrendingSort = (typeof TRENDING_SORTS)[number];

export interface TrendingAuthor {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
}

export interface TrendingAlbumSummary {
  id: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
}

export interface TrendingReviewInput {
  id: string;
  userId: string;
  albumId: string;
  score: number;
  body: string | null;
  createdAt: string;
  album: TrendingAlbumSummary;
  author: TrendingAuthor;
}

export interface TrendingFeaturedReview {
  reviewId: string;
  author: TrendingAuthor;
  score: number;
  body: string;
}

export interface RankedTrendingAlbum {
  album: TrendingAlbumSummary;
  reviewCount: number;
  averageScore: number;
  formattedAverage: string;
  latestReviewAt: string;
  reviewers: TrendingAuthor[];
  featuredReview: TrendingFeaturedReview | null;
}

export interface TrendingReviewerItem {
  author: TrendingAuthor;
  albumCount: number;
  latestAlbumTitle: string;
  latestReviewAt: string;
}

export interface RankTrendingAlbumsOptions {
  sort?: TrendingSort;
  limit?: number;
  viewerId?: string | null;
}

export function parseTrendingSort(param: string | string[] | null | undefined): TrendingSort {
  const raw = Array.isArray(param) ? param[0] : param;
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return normalized === 'nota' ? 'nota' : 'avaliados';
}

function parseTimestampMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function compareDescByCreatedAt(
  a: { createdAt: string; id: string },
  b: { createdAt: string; id: string },
): number {
  const diff = parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt);
  if (diff !== 0) {
    return diff;
  }
  const isoDiff = b.createdAt.localeCompare(a.createdAt);
  if (isoDiff !== 0) {
    return isoDiff;
  }
  return a.id.localeCompare(b.id);
}

function roundAverageScore(rawAverage: number): number {
  const rounded = Math.round(rawAverage * 10) / 10;
  return rounded === 0 ? 0 : rounded;
}

function pickFeaturedReview(
  sortedAlbumRows: readonly TrendingReviewInput[],
  viewerId: string | null | undefined,
): TrendingFeaturedReview | null {
  let best: {
    row: TrendingReviewInput;
    trimmedBody: string;
    isPreferredLength: boolean;
    isOtherUser: boolean;
  } | null = null;

  for (const row of sortedAlbumRows) {
    const trimmedBody = (row.body ?? '').trim();
    if (trimmedBody.length === 0) {
      continue;
    }

    const isPreferredLength = trimmedBody.length >= TRENDING_FEATURED_PREFERRED_MIN_LENGTH;
    const isOtherUser = !viewerId || row.userId !== viewerId;

    if (!best) {
      best = { row, trimmedBody, isPreferredLength, isOtherUser };
      continue;
    }

    if (isPreferredLength !== best.isPreferredLength) {
      if (isPreferredLength) {
        best = { row, trimmedBody, isPreferredLength, isOtherUser };
      }
      continue;
    }

    if (isOtherUser !== best.isOtherUser) {
      if (isOtherUser) {
        best = { row, trimmedBody, isPreferredLength, isOtherUser };
      }
      continue;
    }

    // `sortedAlbumRows` is already ordered most recent first, so keep the earlier match.
  }

  if (!best) {
    return null;
  }

  return {
    reviewId: best.row.id,
    author: best.row.author,
    score: best.row.score,
    body: best.trimmedBody,
  };
}

export function rankTrendingAlbums(
  rows: readonly TrendingReviewInput[],
  options: RankTrendingAlbumsOptions = {},
): RankedTrendingAlbum[] {
  const sort = options.sort ?? 'avaliados';
  const limit = Math.max(0, Math.trunc(options.limit ?? TRENDING_DEFAULT_LIMIT));
  const viewerId = options.viewerId ?? null;

  if (limit === 0 || rows.length === 0) {
    return [];
  }

  const byAlbum = new Map<string, TrendingReviewInput[]>();

  for (const row of rows) {
    if (!isValidScore(row.score)) {
      continue;
    }
    const existing = byAlbum.get(row.albumId);
    if (existing) {
      existing.push(row);
    } else {
      byAlbum.set(row.albumId, [row]);
    }
  }

  interface Candidate {
    item: RankedTrendingAlbum;
    latestMs: number;
  }

  const candidates: Candidate[] = [];

  for (const albumRows of byAlbum.values()) {
    const sortedRows = [...albumRows].sort(compareDescByCreatedAt);
    const reviewCount = sortedRows.length;

    if (sort === 'nota' && reviewCount < TRENDING_MIN_REVIEWS_FOR_SCORE) {
      continue;
    }

    let scoreSum = 0;
    const reviewers: TrendingAuthor[] = [];
    const seenAuthorIds = new Set<string>();

    for (const row of sortedRows) {
      scoreSum += row.score;
      if (
        reviewers.length < TRENDING_MAX_REVIEWERS_PER_ALBUM &&
        !seenAuthorIds.has(row.author.id)
      ) {
        seenAuthorIds.add(row.author.id);
        reviewers.push(row.author);
      }
    }

    const averageScore = roundAverageScore(scoreSum / reviewCount);
    const latest = sortedRows[0]!;

    candidates.push({
      latestMs: parseTimestampMs(latest.createdAt),
      item: {
        album: latest.album,
        reviewCount,
        averageScore,
        formattedAverage: formatAverageScore(averageScore),
        latestReviewAt: latest.createdAt,
        reviewers,
        featuredReview: pickFeaturedReview(sortedRows, viewerId),
      },
    });
  }

  candidates.sort((a, b) => {
    if (sort === 'nota') {
      const avgDiff = b.item.averageScore - a.item.averageScore;
      if (avgDiff !== 0) {
        return avgDiff;
      }
      const countDiff = b.item.reviewCount - a.item.reviewCount;
      if (countDiff !== 0) {
        return countDiff;
      }
    } else {
      const countDiff = b.item.reviewCount - a.item.reviewCount;
      if (countDiff !== 0) {
        return countDiff;
      }
      const avgDiff = b.item.averageScore - a.item.averageScore;
      if (avgDiff !== 0) {
        return avgDiff;
      }
    }

    const latestDiff = b.latestMs - a.latestMs;
    if (latestDiff !== 0) {
      return latestDiff;
    }

    return a.item.album.id.localeCompare(b.item.album.id);
  });

  return candidates.slice(0, limit).map((c) => c.item);
}

export function pickTrendingReviewers(
  rows: readonly TrendingReviewInput[],
  viewerId: string | null | undefined,
  limit: number = TRENDING_DEFAULT_REVIEWERS_LIMIT,
): TrendingReviewerItem[] {
  const boundedLimit = Math.max(0, Math.trunc(limit));
  if (boundedLimit === 0 || rows.length === 0) {
    return [];
  }

  const byUser = new Map<
    string,
    {
      author: TrendingAuthor;
      albumIds: Set<string>;
      latestAlbumTitle: string;
      latestReviewAt: string;
      latestMs: number;
    }
  >();

  for (const row of rows) {
    if (viewerId && row.userId === viewerId) {
      continue;
    }

    const rowMs = parseTimestampMs(row.createdAt);
    const existing = byUser.get(row.userId);
    if (!existing) {
      byUser.set(row.userId, {
        author: row.author,
        albumIds: new Set([row.albumId]),
        latestAlbumTitle: row.album.title,
        latestReviewAt: row.createdAt,
        latestMs: rowMs,
      });
      continue;
    }

    existing.albumIds.add(row.albumId);
    if (
      rowMs > existing.latestMs ||
      (rowMs === existing.latestMs && row.createdAt.localeCompare(existing.latestReviewAt) > 0)
    ) {
      existing.author = row.author;
      existing.latestAlbumTitle = row.album.title;
      existing.latestReviewAt = row.createdAt;
      existing.latestMs = rowMs;
    }
  }

  const items = Array.from(byUser.values());
  items.sort((a, b) => {
    const countDiff = b.albumIds.size - a.albumIds.size;
    if (countDiff !== 0) {
      return countDiff;
    }
    const latestDiff = b.latestMs - a.latestMs;
    if (latestDiff !== 0) {
      return latestDiff;
    }
    return a.author.username.localeCompare(b.author.username);
  });

  return items.slice(0, boundedLimit).map((entry) => ({
    author: entry.author,
    albumCount: entry.albumIds.size,
    latestAlbumTitle: entry.latestAlbumTitle,
    latestReviewAt: entry.latestReviewAt,
  }));
}
