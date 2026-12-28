const FLOAT_TOLERANCE = 1e-9;

export const POLEMICA_MIN_RATINGS = 3;
export const POLEMICA_STDDEV_THRESHOLD = 1.8;
export const MIXED_STDDEV_THRESHOLD = 1.0;
export const MIN_RATINGS_FOR_SPREAD = 2;

export type ScoreSpread = 'similar' | 'mixed' | 'divided';

/**
 * Classifies the group score standard deviation into one of three spread tiers,
 * or returns `null` when fewer than `MIN_RATINGS_FOR_SPREAD` (2) valid scores
 * are present or `stdDev` is missing/invalid.
 */
export function classifyScoreSpread(
  stdDev: number | null,
  ratingCount: number,
): ScoreSpread | null {
  if (
    !Number.isFinite(ratingCount) ||
    ratingCount < MIN_RATINGS_FOR_SPREAD ||
    stdDev === null ||
    !Number.isFinite(stdDev) ||
    stdDev < 0
  ) {
    return null;
  }

  if (stdDev + FLOAT_TOLERANCE >= POLEMICA_STDDEV_THRESHOLD) {
    return 'divided';
  }

  if (stdDev < MIXED_STDDEV_THRESHOLD) {
    return 'similar';
  }

  return 'mixed';
}

/**
 * Returns true when at least `POLEMICA_MIN_RATINGS` (3) ratings exist and
 * their spread qualifies as `'divided'`.
 */
export function isRoundControversial(ratingCount: number, stdDev: number | null): boolean {
  return (
    Number.isFinite(ratingCount) &&
    ratingCount >= POLEMICA_MIN_RATINGS &&
    classifyScoreSpread(stdDev, ratingCount) === 'divided'
  );
}
