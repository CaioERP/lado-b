import type { RoundState } from './round-status';

export const ROUND_CARD_MIN_RATINGS = 2;
export const ROUND_OUTLIER_MIN_RATINGS = 3;
export const ROUND_OUTLIER_MIN_DISTANCE = 1;

const FLOAT_TOLERANCE = 1e-9;

export type RoundCardHighlight<T> =
  | { kind: 'outliers'; people: T[] }
  | { kind: 'range'; min: number; max: number }
  | { kind: 'unanimous'; score: number };

/**
 * Returns the 1 or 2 ratings furthest from the exact arithmetic mean when at least
 * `ROUND_OUTLIER_MIN_RATINGS` ratings exist and the maximum distance is at least
 * `ROUND_OUTLIER_MIN_DISTANCE`. Ties of 3 or more return an empty list.
 */
export function findRoundOutliers<T extends { score: number }>(ratings: readonly T[]): T[] {
  const valid = ratings.filter((item) => Number.isFinite(item.score));
  if (valid.length < ROUND_OUTLIER_MIN_RATINGS) {
    return [];
  }

  let sum = 0;
  for (const item of valid) {
    sum += item.score;
  }
  const mean = sum / valid.length;

  const withDistance = valid.map((item) => ({
    item,
    distance: Math.abs(item.score - mean),
  }));

  let maxDistance = 0;
  for (const entry of withDistance) {
    if (entry.distance > maxDistance) {
      maxDistance = entry.distance;
    }
  }

  if (maxDistance + FLOAT_TOLERANCE < ROUND_OUTLIER_MIN_DISTANCE) {
    return [];
  }

  const tied = withDistance
    .filter((entry) => Math.abs(entry.distance - maxDistance) <= FLOAT_TOLERANCE)
    .map((entry) => entry.item);

  return tied.length <= 2 ? tied : [];
}

/**
 * Selects the bottom highlight block for the round result card:
 * outliers (1-2 furthest), unanimous score, or min..max score range.
 */
export function resolveRoundCardHighlight<T extends { score: number }>(
  ratings: readonly T[],
): RoundCardHighlight<T> | null {
  const valid = ratings.filter((item) => Number.isFinite(item.score));
  if (valid.length === 0) {
    return null;
  }

  const outliers = findRoundOutliers(valid);
  if (outliers.length > 0) {
    return { kind: 'outliers', people: outliers };
  }

  let min = valid[0]!.score;
  let max = valid[0]!.score;
  for (const item of valid) {
    if (item.score < min) {
      min = item.score;
    }
    if (item.score > max) {
      max = item.score;
    }
  }

  if (Math.abs(max - min) <= FLOAT_TOLERANCE) {
    return { kind: 'unanimous', score: min === 0 ? 0 : min };
  }

  return {
    kind: 'range',
    min: min === 0 ? 0 : min,
    max: max === 0 ? 0 : max,
  };
}

/**
 * Only closed rounds with at least 2 ratings can generate and share a round result card.
 */
export function canShareRoundCard(state: RoundState, ratingCount: number): boolean {
  return (
    state === 'closed' && Number.isFinite(ratingCount) && ratingCount >= ROUND_CARD_MIN_RATINGS
  );
}
