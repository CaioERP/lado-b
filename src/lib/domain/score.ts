import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export const MIN_SCORE = 0;
export const MAX_SCORE = 10;
export const SCORE_STEP = 0.5;
export const SCORE_EMPTY_SYMBOL = '–';

export const SCORE_STEPS: readonly number[] = Array.from(
  { length: (MAX_SCORE - MIN_SCORE) / SCORE_STEP + 1 },
  (_, index) => MIN_SCORE + index * SCORE_STEP,
);

/**
 * Returns true if `n` is a valid album score: 0 to 10 inclusive, in steps of 0.5.
 */
export function isValidScore(n: number): boolean {
  if (!Number.isFinite(n)) {
    return false;
  }

  if (n < MIN_SCORE || n > MAX_SCORE) {
    return false;
  }

  return Number.isInteger(n * 2);
}

/**
 * Clamps a numeric score to [0, 10] and snaps it to the nearest 0.5 step.
 */
export function clampAndSnapScore(n: number): number {
  if (!Number.isFinite(n)) {
    return MIN_SCORE;
  }

  const clamped = Math.min(MAX_SCORE, Math.max(MIN_SCORE, n));
  const snapped = Math.round(clamped * 2) / 2;
  return snapped === 0 ? 0 : snapped;
}

/**
 * Steps a score by `deltaSteps` half-point increments (e.g. +1 adds 0.5, -1 subtracts 0.5),
 * clamped to [0, 10].
 */
export function stepScore(current: number, deltaSteps: number): number {
  const base = clampAndSnapScore(current);
  return clampAndSnapScore(base + deltaSteps * SCORE_STEP);
}

/**
 * Maps radiogroup navigation keys (arrows, Home, End) to the next integer score in [0, 10],
 * or returns `null` for unhandled keys.
 */
export function integerScoreForKey(key: string, focusedInteger: number): number | null {
  if (key === 'ArrowRight' || key === 'ArrowUp') {
    return Math.min(MAX_SCORE, focusedInteger + 1);
  }
  if (key === 'ArrowLeft' || key === 'ArrowDown') {
    return Math.max(MIN_SCORE, focusedInteger - 1);
  }
  if (key === 'Home') {
    return MIN_SCORE;
  }
  if (key === 'End') {
    return MAX_SCORE;
  }
  return null;
}

export interface ScorePickerState {
  activeInteger: number | null;
  hasHalfStep: boolean;
  tabbableInteger: number;
  canDecrease: boolean;
  canIncrease: boolean;
}

/**
 * Derives integer cell selection, half-step indicator, roving tabindex target, and ±0.5 bounds.
 */
export function scorePickerState(value: number | null): ScorePickerState {
  const activeInteger = value === null ? null : Math.floor(value);
  const hasHalfStep = value !== null && value % 1 !== 0;

  return {
    activeInteger,
    hasHalfStep,
    tabbableInteger: activeInteger ?? MIN_SCORE,
    canDecrease: value !== null && value > MIN_SCORE,
    canIncrease: value !== null && value < MAX_SCORE,
  };
}

/**
 * Parses a form/query score string (accepts both "." and "," decimal separators) into a valid 0.5-step score.
 */
export function parseScoreInput(raw: string | number | null | undefined): number | null {
  if (typeof raw === 'number') {
    return isValidScore(raw) ? (raw === 0 ? 0 : raw) : null;
  }

  if (typeof raw !== 'string') {
    return null;
  }

  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned || !/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
    return null;
  }

  const parsed = Number(cleaned);
  return isValidScore(parsed) ? (parsed === 0 ? 0 : parsed) : null;
}

/**
 * Formats a non-negative decimal with one decimal place using a point separator (e.g. "0.8", "1.2").
 */
export function formatDecimal(value: number): string {
  const safe = Number.isFinite(value) ? Math.abs(value) : 0;
  const rounded = Math.round(safe * 10) / 10;
  return (rounded === 0 ? 0 : rounded).toFixed(1);
}

/**
 * Formats a numeric score for display: "10" for 10, otherwise one decimal place (e.g. "9.0", "7.5").
 */
export function formatScore(n: number): string {
  if (!Number.isFinite(n)) {
    throw new RangeError('Score must be a finite number');
  }

  const normalized = n === 0 ? 0 : n;
  const fixed = normalized.toFixed(1);

  return fixed === '10.0' ? '10' : fixed;
}

/**
 * Formats an average score with one decimal place (e.g. "8.4", "10"), or "–" when null.
 */
export function formatAverageScore(avg: number | null): string {
  if (avg === null || !Number.isFinite(avg)) {
    return SCORE_EMPTY_SYMBOL;
  }

  return formatScore(Math.round(avg * 10) / 10);
}

/**
 * Builds the accessible label for a score (e.g. "Nota 9.5 de 10" / "Score 9.5 out of 10") or empty label when null.
 */
export function formatScoreAriaLabel(
  value: number | null,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'common');
  if (value === null) {
    return t('scoreEmptyAria');
  }

  return t('scoreAria', { score: formatScore(value) });
}

export interface ScoreCountInput {
  score: number;
  count: number;
}

export interface ScoreDistributionBucket {
  /** Integer bucket index 0..10. Buckets 0..9 aggregate X and X.5; bucket 10 is exact 10. */
  bucket: number;
  label: string;
  rangeLabel: string;
  count: number;
  /** Bar height percentage relative to the highest bucket (0..100). */
  heightPercent: number;
  /** Share of total reviews (0..100). */
  sharePercent: number;
}

export interface ScoreDistributionSummary {
  buckets: ScoreDistributionBucket[];
  totalCount: number;
  maxBucketCount: number;
  /** Accessible localized text summary of non-empty buckets. */
  summaryText: string;
}

/**
 * Formats a score distribution bucket's range label (e.g. "0 a 0.5" / "0 to 0.5", "10").
 */
export function formatScoreDistributionBucketRange(
  bucket: number,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (bucket === 10) {
    return '10';
  }
  const t = getTranslator(locale, 'profile');
  return t('scoreDistBucketRange', {
    min: bucket,
    max: formatScore(bucket + SCORE_STEP),
  });
}

/**
 * Builds the localized screen-reader summary text for a score distribution.
 */
export function formatScoreDistributionSummary(
  buckets: readonly Pick<ScoreDistributionBucket, 'bucket' | 'count'>[],
  totalCount: number,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'profile');
  const nonEmptyParts = buckets
    .filter((item) => item.count > 0)
    .map((item) =>
      t('scoreDistSummaryPart', {
        count: item.count,
        range: formatScoreDistributionBucketRange(item.bucket, locale),
      }),
    );

  if (nonEmptyParts.length === 0) {
    return t('scoreDistSummaryEmpty');
  }

  return t('scoreDistSummary', {
    count: totalCount,
    parts: nonEmptyParts.join('; '),
  });
}

/**
 * Groups 0.5-step review counts into 11 integer buckets (0..9 cover X..X.5; 10 covers 10).
 */
export function buildScoreDistribution(
  rows: readonly ScoreCountInput[],
  locale: Locale = DEFAULT_LOCALE,
): ScoreDistributionSummary {
  const counts = new Array<number>(11).fill(0);

  for (const row of rows) {
    if (!isValidScore(row.score) || !Number.isFinite(row.count) || row.count <= 0) {
      continue;
    }

    const bucketIndex = Math.min(10, Math.max(0, Math.floor(row.score)));
    counts[bucketIndex] = (counts[bucketIndex] ?? 0) + Math.trunc(row.count);
  }

  const totalCount = counts.reduce((sum, n) => sum + n, 0);
  const maxBucketCount = counts.reduce((max, n) => (n > max ? n : max), 0);

  const buckets: ScoreDistributionBucket[] = counts.map((count, bucket) => {
    const label = String(bucket);
    const rangeLabel = formatScoreDistributionBucketRange(bucket, locale);
    const heightPercent = maxBucketCount > 0 ? Math.round((count / maxBucketCount) * 100) : 0;
    const sharePercent = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;

    return {
      bucket,
      label,
      rangeLabel,
      count,
      heightPercent,
      sharePercent,
    };
  });

  const summaryText = formatScoreDistributionSummary(buckets, totalCount, locale);

  return {
    buckets,
    totalCount,
    maxBucketCount,
    summaryText,
  };
}
