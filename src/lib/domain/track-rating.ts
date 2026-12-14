import { stripEditionSuffixes } from '@/lib/catalog/musicbrainz-core.mjs';
import { isValidScore } from './score';

/**
 * Cleans trailing reissue/remaster/edition suffixes from a track title for display
 * while preserving real subtitles and falling back to the original title if empty.
 */
export function formatTrackDisplayTitle(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) {
    return '';
  }

  const cleaned = stripEditionSuffixes(trimmed);
  return cleaned || trimmed;
}

export interface ViewerFavoriteTrack {
  trackId: string;
  title: string;
  score: number;
  discNumber: number;
  position: number;
}

export interface TrackRatingRowLike {
  trackId: string;
  userId: string;
  score: number;
}

export interface TrackRatingSummary {
  trackId: string;
  viewerScore: number | null;
  averageScore: number | null;
  ratingCount: number;
  /** Sum and count excluding the viewer so optimistic client edits stay exact. */
  otherSum: number;
  otherCount: number;
}

export interface TrackSummaryInput {
  id: string;
  title: string;
  discNumber: number;
  position: number;
}

export interface GroupFavoriteTrack {
  trackId: string;
  title: string;
  discNumber: number;
  position: number;
  averageScore: number;
  ratingCount: number;
}

export const GROUP_FAVORITE_TRACK_MIN_RATINGS = 2;

/**
 * Aggregates visible per-track ratings for an album, separating the viewer's own score
 * from other users' scores so client-side updates can recompute the visible average accurately.
 */
export function summarizeAlbumTrackRatings(
  rows: readonly TrackRatingRowLike[],
  viewerId: string,
): Record<string, TrackRatingSummary> {
  const map: Record<string, TrackRatingSummary> = {};

  for (const row of rows) {
    if (!isValidScore(row.score)) {
      continue;
    }

    const existing = map[row.trackId] ?? {
      trackId: row.trackId,
      viewerScore: null,
      averageScore: null,
      ratingCount: 0,
      otherSum: 0,
      otherCount: 0,
    };

    if (row.userId === viewerId) {
      existing.viewerScore = row.score;
    } else {
      existing.otherSum += row.score;
      existing.otherCount += 1;
    }

    map[row.trackId] = existing;
  }

  for (const summary of Object.values(map)) {
    const hasViewer = summary.viewerScore !== null;
    const totalCount = summary.otherCount + (hasViewer ? 1 : 0);
    const totalSum = summary.otherSum + (summary.viewerScore ?? 0);
    summary.ratingCount = totalCount;
    summary.averageScore = totalCount > 0 ? totalSum / totalCount : null;
  }

  return map;
}

/**
 * Recomputes the visible average and count for a track given the other users' aggregate
 * and the viewer's current (possibly optimistic) score.
 */
export function computeTrackVisibleStats(
  otherSum: number,
  otherCount: number,
  viewerScore: number | null,
): { averageScore: number | null; ratingCount: number } {
  const safeOtherCount = Number.isInteger(otherCount) && otherCount > 0 ? otherCount : 0;
  const safeOtherSum = safeOtherCount > 0 && Number.isFinite(otherSum) ? otherSum : 0;

  if (viewerScore !== null && isValidScore(viewerScore)) {
    const ratingCount = safeOtherCount + 1;
    return {
      averageScore: (safeOtherSum + viewerScore) / ratingCount,
      ratingCount,
    };
  }

  return {
    averageScore: safeOtherCount > 0 ? safeOtherSum / safeOtherCount : null,
    ratingCount: safeOtherCount,
  };
}

/**
 * Picks the "Faixa favorita do grupo" for a revealed round:
 * the track with the highest average among group members' visible ratings (min 2 ratings).
 * Tie-breaks by higher rating count, then earlier disc/position.
 */
export function computeGroupFavoriteTrack(
  rows: readonly { trackId: string; score: number }[],
  tracks: readonly TrackSummaryInput[],
  minRatings: number = GROUP_FAVORITE_TRACK_MIN_RATINGS,
): GroupFavoriteTrack | null {
  const trackById = new Map<string, TrackSummaryInput>();
  for (const track of tracks) {
    trackById.set(track.id, track);
  }

  const agg = new Map<string, { sum: number; count: number }>();
  for (const row of rows) {
    if (!isValidScore(row.score) || !trackById.has(row.trackId)) {
      continue;
    }
    const current = agg.get(row.trackId) ?? { sum: 0, count: 0 };
    current.sum += row.score;
    current.count += 1;
    agg.set(row.trackId, current);
  }

  let best: GroupFavoriteTrack | null = null;
  const EPSILON = 1e-9;

  for (const [trackId, { sum, count }] of agg.entries()) {
    if (count < minRatings) {
      continue;
    }

    const track = trackById.get(trackId);
    if (!track) {
      continue;
    }

    const averageScore = sum / count;
    const candidate: GroupFavoriteTrack = {
      trackId,
      title: track.title,
      discNumber: track.discNumber,
      position: track.position,
      averageScore,
      ratingCount: count,
    };

    if (!best) {
      best = candidate;
      continue;
    }

    if (candidate.averageScore > best.averageScore + EPSILON) {
      best = candidate;
    } else if (Math.abs(candidate.averageScore - best.averageScore) <= EPSILON) {
      if (
        candidate.ratingCount > best.ratingCount ||
        (candidate.ratingCount === best.ratingCount &&
          (candidate.discNumber < best.discNumber ||
            (candidate.discNumber === best.discNumber && candidate.position < best.position)))
      ) {
        best = candidate;
      }
    }
  }

  return best;
}

/**
 * Derives the viewer's favorite track on an album from their highest per-track rating.
 * Tie-breaks deterministically by earlier disc number, then earlier track position.
 * Returns null if the viewer has not rated any track on the album.
 */
export function deriveViewerFavoriteTrack(
  tracks: readonly TrackSummaryInput[],
  viewerScores: Readonly<Record<string, number | null | undefined>>,
): ViewerFavoriteTrack | null {
  let best: ViewerFavoriteTrack | null = null;

  for (const track of tracks) {
    const score = viewerScores[track.id];
    if (typeof score !== 'number' || !isValidScore(score)) {
      continue;
    }

    const candidate: ViewerFavoriteTrack = {
      trackId: track.id,
      title: formatTrackDisplayTitle(track.title),
      score,
      discNumber: track.discNumber,
      position: track.position,
    };

    if (!best) {
      best = candidate;
      continue;
    }

    if (
      candidate.score > best.score ||
      (candidate.score === best.score &&
        (candidate.discNumber < best.discNumber ||
          (candidate.discNumber === best.discNumber && candidate.position < best.position)))
    ) {
      best = candidate;
    }
  }

  return best;
}
