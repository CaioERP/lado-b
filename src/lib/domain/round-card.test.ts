import { describe, expect, it } from 'vitest';
import { buildCardDownloadFilename } from '@/lib/domain/retention';
import {
  canShareRoundCard,
  findRoundOutliers,
  resolveRoundCardHighlight,
  ROUND_CARD_MIN_RATINGS,
  ROUND_OUTLIER_MIN_DISTANCE,
  ROUND_OUTLIER_MIN_RATINGS,
} from '@/lib/domain/round-card';

function makeRatings(scores: number[]) {
  return scores.map((score, index) => ({
    id: `u${index + 1}`,
    score,
  }));
}

describe('round card constants', () => {
  it('exposes expected thresholds', () => {
    expect(ROUND_CARD_MIN_RATINGS).toBe(2);
    expect(ROUND_OUTLIER_MIN_RATINGS).toBe(3);
    expect(ROUND_OUTLIER_MIN_DISTANCE).toBe(1);
  });
});

describe('findRoundOutliers', () => {
  it('returns the single member furthest from the exact mean', () => {
    const ratings = makeRatings([8, 8, 8, 4]);
    expect(findRoundOutliers(ratings)).toEqual([{ id: 'u4', score: 4 }]);
  });

  it('returns both members on a two-way tie at maximum distance', () => {
    const ratings = makeRatings([5, 7, 9]);
    expect(findRoundOutliers(ratings)).toEqual([
      { id: 'u1', score: 5 },
      { id: 'u3', score: 9 },
    ]);
  });

  it('returns empty when fewer than 3 ratings exist', () => {
    expect(findRoundOutliers(makeRatings([9, 4]))).toEqual([]);
  });

  it('returns empty when maximum distance is strictly less than 1.0', () => {
    expect(findRoundOutliers(makeRatings([7, 7.5, 8]))).toEqual([]);
  });

  it('returns empty on a tie among three or more members', () => {
    expect(findRoundOutliers(makeRatings([2, 2, 2, 8, 8, 8]))).toEqual([]);
    expect(findRoundOutliers(makeRatings([6, 6, 6, 9, 9, 9]))).toEqual([]);
  });

  it('includes an outlier at distance exactly 1.0 with tolerance', () => {
    const ratings = makeRatings([7, 7, 8.5]);
    expect(findRoundOutliers(ratings)).toEqual([{ id: 'u3', score: 8.5 }]);
  });

  it('handles floating-point exact mean without drift', () => {
    // (6.5 + 8.5 + 9.5) / 3 = 8.166666..., max dist = |6.5 - 8.166666...| = 1.666...
    const ratings = makeRatings([6.5, 8.5, 9.5]);
    expect(findRoundOutliers(ratings)).toEqual([{ id: 'u1', score: 6.5 }]);

    // (0.1 + 0.2 + 0.3) style or 0.5-step ties: [7.5, 8.5, 9.5] -> mean 8.5, dists [1, 0, 1]
    const tie = makeRatings([7.5, 8.5, 9.5]);
    expect(findRoundOutliers(tie)).toEqual([
      { id: 'u1', score: 7.5 },
      { id: 'u3', score: 9.5 },
    ]);
  });
});

describe('resolveRoundCardHighlight', () => {
  it('returns null for empty ratings', () => {
    expect(resolveRoundCardHighlight([])).toBeNull();
  });

  it('returns unanimous when all scores are equal', () => {
    expect(resolveRoundCardHighlight(makeRatings([8, 8]))).toEqual({
      kind: 'unanimous',
      score: 8,
    });
  });

  it('returns range when there are no outliers and scores differ', () => {
    expect(resolveRoundCardHighlight(makeRatings([7, 8]))).toEqual({
      kind: 'range',
      min: 7,
      max: 8,
    });

    expect(resolveRoundCardHighlight(makeRatings([2, 2, 2, 8, 8, 8]))).toEqual({
      kind: 'range',
      min: 2,
      max: 8,
    });
  });

  it('returns outliers when eligible', () => {
    const ratings = makeRatings([8, 8, 8, 4]);
    expect(resolveRoundCardHighlight(ratings)).toEqual({
      kind: 'outliers',
      people: [{ id: 'u4', score: 4 }],
    });
  });
});

describe('canShareRoundCard', () => {
  it('allows sharing only for closed rounds with at least 2 ratings', () => {
    expect(canShareRoundCard('closed', 2)).toBe(true);
    expect(canShareRoundCard('closed', 5)).toBe(true);
    expect(canShareRoundCard('closed', 1)).toBe(false);
    expect(canShareRoundCard('closed', 0)).toBe(false);
    expect(canShareRoundCard('open', 5)).toBe(false);
    expect(canShareRoundCard('awaiting_pick', 0)).toBe(false);
  });
});

describe('buildCardDownloadFilename', () => {
  it('supports rodada kind', () => {
    expect(buildCardDownloadFilename('rodada', 'Domingo de Disco-1')).toBe(
      'lado-b-rodada-domingo-de-disco-1.png',
    );
  });
});
