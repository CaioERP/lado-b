import { isRoundControversial } from '@/lib/domain/score-spread';
import { formatScore, isValidScore } from '@/lib/domain/score';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

/**
 * Minimum number of current group members required for a joint "Nota do grupo".
 * A 1-person group has no joint consensus — only a single individual rating.
 */
export const MIN_GROUP_SCORE_MEMBERS = 2;

export interface GroupScoreReviewInput {
  userId: string;
  score: number;
}

export interface GroupScoreSummary {
  /** Arithmetic mean of all current members' scores, rounded half-up to 1 decimal. */
  score: number;
  /** Unrounded arithmetic mean. */
  exactMean: number;
  /** Score formatted with `formatScore()` (e.g. "8.2", "9.0", "10"). */
  formatted: string;
  /** Population standard deviation across the members' scores. */
  stdDev: number | null;
  /** True when the group ratings meet the existing polêmica criteria (>= 3 ratings and stddev >= 1.8). */
  isControversial: boolean;
  /** Number of current members who rated (equals `memberCount` when complete). */
  ratedCount: number;
  /** Total number of current members in the group. */
  memberCount: number;
}

export interface GroupScoreResult {
  /** Arithmetic mean rounded half-up to 1 decimal when every current member has rated; otherwise null. */
  score: number | null;
  /** Unrounded arithmetic mean when eligible; otherwise null. */
  exactMean: number | null;
  /** Score formatted with `formatScore()` when eligible; otherwise null. */
  formatted: string | null;
  /** Population standard deviation across visible current-member scores (when >= 2); otherwise null. */
  stdDev: number | null;
  /** True when visible current-member ratings meet the existing polêmica criteria. */
  isControversial: boolean;
  /** Count of unique current members with a valid visible review. */
  ratedCount: number;
  /** Total count of unique current members in the group. */
  memberCount: number;
  /** Number of current members who have not yet reviewed (or whose review is not visible). */
  missingCount: number;
  /** True iff `memberCount >= MIN_GROUP_SCORE_MEMBERS` and every current member has a valid visible review. */
  isComplete: boolean;
}

/**
 * Computes the joint "Nota do grupo" strictly from visible individual reviews and
 * the list of current group member IDs.
 *
 * Eligibility rules:
 * - Only reviews belonging to `currentMemberIds` with valid 0.5-step scores [0, 10] are counted.
 * - Requires at least `MIN_GROUP_SCORE_MEMBERS` (2) current members.
 * - Requires EVERY current member to have a visible review (`ratedCount === memberCount`).
 * - Arithmetic mean is rounded half-up to 1 decimal using exact integer arithmetic on
 *   half-point units (`score * 2`), avoiding floating-point boundary drift and double rounding.
 */
export function computeGroupScore(
  currentMemberIds: readonly string[],
  visibleReviews: readonly GroupScoreReviewInput[],
): GroupScoreResult {
  const memberSet = new Set<string>();
  for (const id of currentMemberIds) {
    if (typeof id === 'string' && id.length > 0) {
      memberSet.add(id);
    }
  }

  const memberCount = memberSet.size;
  if (memberCount === 0) {
    return {
      score: null,
      exactMean: null,
      formatted: null,
      stdDev: null,
      isControversial: false,
      ratedCount: 0,
      memberCount: 0,
      missingCount: 0,
      isComplete: false,
    };
  }

  const scoreByMember = new Map<string, number>();
  for (const review of visibleReviews) {
    if (!memberSet.has(review.userId)) {
      continue;
    }
    if (!isValidScore(review.score)) {
      continue;
    }
    if (!scoreByMember.has(review.userId)) {
      scoreByMember.set(review.userId, review.score === 0 ? 0 : review.score);
    }
  }

  const scores = Array.from(scoreByMember.values());
  const ratedCount = scores.length;
  const missingCount = Math.max(0, memberCount - ratedCount);

  let stdDev: number | null = null;
  if (ratedCount >= 2) {
    const rawMean = scores.reduce((acc, value) => acc + value, 0) / ratedCount;
    const variance = scores.reduce((acc, value) => acc + (value - rawMean) ** 2, 0) / ratedCount;
    stdDev = Math.sqrt(variance);
  }

  const isControversial = isRoundControversial(ratedCount, stdDev);
  const isComplete = memberCount >= MIN_GROUP_SCORE_MEMBERS && ratedCount === memberCount;

  if (!isComplete) {
    return {
      score: null,
      exactMean: null,
      formatted: null,
      stdDev,
      isControversial,
      ratedCount,
      memberCount,
      missingCount,
      isComplete: false,
    };
  }

  // Exact arithmetic on half-point integers (every valid score is k / 2).
  let twiceSum = 0;
  for (const value of scores) {
    twiceSum += Math.round(value * 2);
  }
  const denom = memberCount * 2;
  const exactMean = twiceSum / denom;

  const scaled = twiceSum * 10;
  const quotient = Math.floor(scaled / denom);
  const remainder = scaled % denom;
  const roundedTenths = remainder * 2 >= denom ? quotient + 1 : quotient;
  const score = roundedTenths === 0 ? 0 : roundedTenths / 10;

  return {
    score,
    exactMean,
    formatted: formatScore(score),
    stdDev,
    isControversial,
    ratedCount,
    memberCount,
    missingCount: 0,
    isComplete: true,
  };
}

/**
 * Extracts a compact summary object when `result.isComplete` is true, or `null` otherwise.
 */
export function toGroupScoreSummary(result: GroupScoreResult): GroupScoreSummary | null {
  if (
    !result.isComplete ||
    result.score === null ||
    result.exactMean === null ||
    !result.formatted
  ) {
    return null;
  }

  return {
    score: result.score,
    exactMean: result.exactMean,
    formatted: result.formatted,
    stdDev: result.stdDev,
    isControversial: result.isControversial,
    ratedCount: result.ratedCount,
    memberCount: result.memberCount,
  };
}

/**
 * Accessible label for a completed joint group score (e.g. "Nota do grupo 8.2 de 10" / "Group score 8.2 out of 10").
 */
export function formatGroupScoreAriaLabel(score: number, locale: Locale = DEFAULT_LOCALE): string {
  const t = getTranslator(locale, 'common');
  return t('groupScoreAria', { score: formatScore(score) });
}

/**
 * Optional concise localized hint when a group is missing ratings to unlock "Nota do grupo" / "Group score".
 */
export function formatMissingForGroupScore(
  missingCount: number,
  memberCount: number,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  const safeMissing = Math.max(0, Math.trunc(missingCount));
  const safeMembers = Math.max(0, Math.trunc(memberCount));

  if (safeMembers < MIN_GROUP_SCORE_MEMBERS || safeMissing === 0) {
    return null;
  }

  const t = getTranslator(locale, 'social');
  return t('missingForGroupScore', { count: safeMissing });
}
