import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export type RoundState = 'awaiting_pick' | 'open' | 'closed';

export interface RoundTimestamps {
  albumId: string | null;
  pickerDeadline: string;
  opensAt: string | null;
  closesAt: string | null;
  closedEarlyBy?: string | null;
}

export const REVEAL_INITIAL_DELAY_MS = 450;
export const REVEAL_CARD_DURATION_MS = 800;
export const REVEAL_CARD_STEP_MS = 1050;
export const REVEAL_LAST_CARD_EXTRA_PAUSE_MS = 700;
export const REVEAL_FINALE_DELAY_MS = 650;
// Long enough to scroll the finale into view on mobile and let the group score count up.
export const REVEAL_LIST_DELAY_MS = 1400;
export const POLEMICA_MIN_RATINGS = 3;
export const POLEMICA_STDDEV_THRESHOLD = 1.8;

/**
 * Derives the current state of a round from its timestamps and album pick.
 * - awaiting_pick: albumId is null (whether or not pickerDeadline has elapsed before advance)
 * - open: albumId is set, not closed early, and now < closesAt
 * - closed: albumId is set and (closedEarlyBy is set OR now >= closesAt)
 */
export function deriveRoundState(round: RoundTimestamps, nowMs: number = Date.now()): RoundState {
  if (!round.albumId || !round.opensAt || !round.closesAt) {
    return 'awaiting_pick';
  }

  if (round.closedEarlyBy) {
    return 'closed';
  }

  const closesMs = Date.parse(round.closesAt);
  if (Number.isFinite(closesMs) && nowMs >= closesMs) {
    return 'closed';
  }

  return 'open';
}

export function isPickerDeadlineExpired(
  pickerDeadlineIso: string,
  nowMs: number = Date.now(),
): boolean {
  const deadlineMs = Date.parse(pickerDeadlineIso);
  return !Number.isFinite(deadlineMs) || nowMs >= deadlineMs;
}

/**
 * Formats remaining duration until `targetIso` in concise localized phrasing.
 * Examples (pt-BR): "5 dias", "31 h", "45 min", "menos de 1 min", "agora".
 * Examples (en): "5 days", "31h", "45 min", "less than 1 min", "now".
 */
export function formatTimeLeftPtBr(
  targetIso: string,
  nowMs: number = Date.now(),
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'common');
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) {
    return t('timeLeftUnavailable');
  }

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return t('timeLeftNow');
  }

  const oneMinuteMs = 60_000;
  const oneHourMs = 3_600_000;
  const oneDayMs = 86_400_000;

  if (diffMs < oneMinuteMs) {
    return t('timeLeftUnderOneMinute');
  }

  if (diffMs < oneHourMs) {
    const minutes = Math.ceil(diffMs / oneMinuteMs);
    return t('timeLeftMinutes', { count: minutes });
  }

  if (diffMs < 48 * oneHourMs) {
    const hours = Math.ceil(diffMs / oneHourMs);
    return t('timeLeftHours', { count: hours });
  }

  const days = Math.ceil(diffMs / oneDayMs);
  return t('timeLeftDays', { count: days });
}

export function formatPickerTurnHeadline(
  pickerDisplayName: string,
  isViewerPicker: boolean,
  pickerDeadlineIso: string,
  nowMs: number = Date.now(),
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'rounds');
  const tCommon = getTranslator(locale, 'common');
  const timeLeft = formatTimeLeftPtBr(pickerDeadlineIso, nowMs, locale);
  const who = isViewerPicker
    ? t('pickerTurnSelf')
    : t('pickerTurnOther', { name: pickerDisplayName });
  if (timeLeft === tCommon('timeLeftNow')) {
    return t('pickerTurnExpired', { who });
  }
  return t('pickerTurnDueIn', { who, time: timeLeft });
}

export function formatRoundClosesLabel(
  closesAtIso: string,
  nowMs: number = Date.now(),
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'home');
  const tCommon = getTranslator(locale, 'common');
  const timeLeft = formatTimeLeftPtBr(closesAtIso, nowMs, locale);
  if (timeLeft === tCommon('timeLeftNow')) {
    return t('roundClosed');
  }
  return t('roundClosesIn', { time: timeLeft });
}

export function formatRoundProgressLabel(
  ratedCount: number,
  memberCount: number,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'home');
  const safeRated = Math.max(0, Math.trunc(ratedCount));
  const safeMembers = Math.max(0, Math.trunc(memberCount));
  return t('roundProgress', { rated: safeRated, members: safeMembers });
}

/**
 * Formats the round picker line in the header, switching to "Você escolheu" / "Picked by you"
 * when the signed-in viewer is the picker.
 */
export function formatRoundPickerLabel(
  pickerDisplayName: string,
  isViewerPicker: boolean,
  state: RoundState,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'rounds');
  if (state === 'awaiting_pick') {
    return isViewerPicker
      ? t('pickerAwaitingSelf')
      : t('pickerAwaitingOther', { name: pickerDisplayName });
  }
  return isViewerPicker ? t('pickedBySelf') : t('pickedByOther', { name: pickerDisplayName });
}

/**
 * Accessible status text for each member in the compact blind-round avatar strip.
 */
export function formatBlindMemberStatus(
  displayName: string,
  hasReviewed: boolean,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'rounds');
  return hasReviewed
    ? t('blindMemberRated', { name: displayName })
    : t('blindMemberPending', { name: displayName });
}

/**
 * Hint shown while picking a round album: which other members already rated it
 * (their existing review counts for the round, so they won't need to rate again).
 */
export function formatMembersAlreadyRatedLabel(
  names: readonly string[],
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  if (names.length === 0) {
    return null;
  }
  const t = getTranslator(locale, 'search');
  if (names.length === 1) {
    return t('membersRatedOne', { name: names[0]! });
  }
  if (names.length <= 3) {
    return t('membersRatedList', {
      initial: names.slice(0, -1).join(', '),
      last: names[names.length - 1]!,
    });
  }
  return t('membersRatedOverflow', {
    first: names[0]!,
    second: names[1]!,
    rest: names.length - 2,
  });
}

export interface RevealTimingItem {
  index: number;
  delayMs: number;
  durationMs: number;
}

/**
 * Orders reveal entries in ascending score order (lowest first, highest last),
 * preserving input order on ties (stable sort).
 */
export function sortRevealEntriesAscending<T extends { score: number }>(
  entries: readonly T[],
): T[] {
  return [...entries].sort((a, b) => a.score - b.score);
}

/**
 * Computes deliberate staggered flip timings for "virar o disco":
 * - a short beat before the first card flips (`REVEAL_INITIAL_DELAY_MS`),
 * - unhurried per-card flips (`REVEAL_CARD_DURATION_MS`, spaced by `REVEAL_CARD_STEP_MS`),
 * - an extra suspense pause before the last (highest) card when 2+ cards flip.
 * Under reduced motion, all delays and durations collapse to 0ms.
 */
export function computeRevealStagger(
  count: number,
  options?: {
    initialDelayMs?: number;
    stepMs?: number;
    cardDurationMs?: number;
    lastCardExtraPauseMs?: number;
    reducedMotion?: boolean;
  },
): RevealTimingItem[] {
  const safeCount = Math.max(0, Math.trunc(count));
  if (safeCount === 0) {
    return [];
  }

  if (options?.reducedMotion) {
    return Array.from({ length: safeCount }, (_, index) => ({
      index,
      delayMs: 0,
      durationMs: 0,
    }));
  }

  const initialDelayMs = Math.max(
    0,
    Math.trunc(options?.initialDelayMs ?? REVEAL_INITIAL_DELAY_MS),
  );
  const stepMs = Math.max(0, Math.trunc(options?.stepMs ?? REVEAL_CARD_STEP_MS));
  const durationMs = Math.max(100, Math.trunc(options?.cardDurationMs ?? REVEAL_CARD_DURATION_MS));
  const lastCardExtraPauseMs = Math.max(
    0,
    Math.trunc(options?.lastCardExtraPauseMs ?? REVEAL_LAST_CARD_EXTRA_PAUSE_MS),
  );

  return Array.from({ length: safeCount }, (_, index) => {
    const isClimaxCard = safeCount >= 2 && index === safeCount - 1;
    const extraPause = isClimaxCard ? lastCardExtraPauseMs : 0;

    return {
      index,
      delayMs: initialDelayMs + index * stepMs + extraPause,
      durationMs,
    };
  });
}

/**
 * Returns the elapsed milliseconds until the last card in `timings` finishes flipping.
 */
export function computeRevealTotalDurationMs(timings: readonly RevealTimingItem[]): number {
  if (timings.length === 0) {
    return 0;
  }

  let maxEndMs = 0;
  for (const item of timings) {
    const endMs = item.delayMs + item.durationMs;
    if (endMs > maxEndMs) {
      maxEndMs = endMs;
    }
  }
  return maxEndMs;
}

export function getRevealStorageKey(viewerId: string, roundId: string): string {
  return `ladob:round-reveal:${viewerId}:${roundId}`;
}

export function isRoundControversial(ratingCount: number, stdDev: number | null): boolean {
  return (
    ratingCount >= POLEMICA_MIN_RATINGS &&
    stdDev !== null &&
    Number.isFinite(stdDev) &&
    stdDev >= POLEMICA_STDDEV_THRESHOLD
  );
}

/**
 * Flags an individual score as strong disagreement when it departs from the group mean
 * by at least the existing polêmica threshold (`POLEMICA_STDDEV_THRESHOLD` = 1.8) with
 * at least `POLEMICA_MIN_RATINGS` (3) ratings.
 */
export function isScoreStrongDisagreement(
  score: number,
  mean: number | null,
  ratingCount: number,
): boolean {
  if (
    ratingCount < POLEMICA_MIN_RATINGS ||
    mean === null ||
    !Number.isFinite(mean) ||
    !Number.isFinite(score)
  ) {
    return false;
  }

  return Math.abs(score - mean) + 1e-9 >= POLEMICA_STDDEV_THRESHOLD;
}

export function resolveRoundScoreTone(options: {
  score: number;
  mean: number | null;
  ratingCount: number;
  isViewer: boolean;
}): 'mine' | 'other' | 'conflict' {
  if (isScoreStrongDisagreement(options.score, options.mean, options.ratingCount)) {
    return 'conflict';
  }
  return options.isViewer ? 'mine' : 'other';
}

/**
 * Only the round picker or a group owner/admin can manually close an open round early.
 */
export function canCloseRoundEarly(options: {
  state: RoundState;
  isViewerPicker: boolean;
  canManageGroup: boolean;
}): boolean {
  return options.state === 'open' && (options.isViewerPicker || options.canManageGroup);
}

/**
 * Mirrors `_advance_group_rounds_locked` rotation selection to predict the next picker
 * once the current round closes (members must already be sorted by rotation_order asc).
 */
export function findNextPickerInRotation<
  T extends { userId: string; displayName: string; rotationOrder: number },
>(
  membersInRotationOrder: readonly T[],
  currentPickerId: string | null,
  currentPickerRotationOrder: number | null,
): T | null {
  if (membersInRotationOrder.length === 0) {
    return null;
  }

  const lastOrder =
    currentPickerRotationOrder ??
    membersInRotationOrder.find((member) => member.userId === currentPickerId)?.rotationOrder ??
    0;

  return (
    membersInRotationOrder.find((member) => member.rotationOrder > lastOrder) ??
    membersInRotationOrder[0] ??
    null
  );
}

function formatNameList(names: readonly string[], locale: Locale): string {
  if (names.length === 0) {
    return '';
  }
  if (names.length === 1) {
    return names[0]!;
  }
  const t = getTranslator(locale, 'rounds');
  if (names.length <= 4) {
    return `${names.slice(0, -1).join(', ')}${t('listConjunction')}${names[names.length - 1]}`;
  }
  return t('listMoreSuffix', {
    list: names.slice(0, 3).join(', '),
    rest: names.length - 3,
  });
}

/**
 * Builds the localized confirmation description shown before closing an open round early.
 */
export function formatCloseRoundEarlyConfirmation(options: {
  pendingMemberNames: readonly string[];
  nextPickerName?: string | null;
  isViewerNextPicker?: boolean;
  roundsEnabled?: boolean;
  locale?: Locale;
}): string {
  const locale = options.locale ?? DEFAULT_LOCALE;
  const t = getTranslator(locale, 'rounds');
  const cleanPending = options.pendingMemberNames
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
  const roundsEnabled = options.roundsEnabled ?? true;
  const cleanNextPicker = options.nextPickerName?.trim() || null;

  if (cleanPending.length === 0) {
    const nextClause =
      roundsEnabled && (options.isViewerNextPicker || cleanNextPicker)
        ? options.isViewerNextPicker
          ? t('closeConfirmNextSelf')
          : t('closeConfirmNextOther', { name: cleanNextPicker! })
        : '';
    return t('closeConfirmAllRated', { nextClause });
  }

  const nextClause = roundsEnabled
    ? options.isViewerNextPicker
      ? t('closeConfirmNextSelf')
      : cleanNextPicker
        ? t('closeConfirmNextOther', { name: cleanNextPicker })
        : t('closeConfirmNextGeneric')
    : '';

  return t('closeConfirmMissing', {
    count: cleanPending.length,
    names: formatNameList(cleanPending, locale),
    nextClause,
  });
}

/**
 * Builds the localized countdown notice shown on an open round once every member has rated
 * (`all_rated_at` is set), capping the reveal to at most 24h from the last rating.
 */
export function formatAllRatedCountdownLabel(
  closesAtIso: string,
  canCloseEarly: boolean,
  nowMs: number = Date.now(),
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'rounds');
  const tCommon = getTranslator(locale, 'common');
  const timeLeft = formatTimeLeftPtBr(closesAtIso, nowMs, locale);
  const earlySuffix = canCloseEarly ? t('allRatedEarlySuffix') : '';

  if (timeLeft === tCommon('timeLeftNow') || timeLeft === tCommon('timeLeftUnavailable')) {
    return t('allRatedSoon', { earlySuffix });
  }

  if (timeLeft === tCommon('timeLeftUnderOneMinute')) {
    return t('allRatedUnderOneMin', { earlySuffix });
  }

  const hoursMatch = /^(\d+)\s?h$/.exec(timeLeft);
  const expandedTimeLeft = hoursMatch
    ? t('allRatedHours', { count: Number.parseInt(hoursMatch[1]!, 10) })
    : timeLeft;

  return t('allRatedWithin', { time: expandedTimeLeft, earlySuffix });
}

/**
 * Builds the subtle attribution line shown on a closed round that was manually closed early.
 */
export function formatClosedEarlyByLabel(
  closedEarlyByDisplayName: string | null,
  isClosedByViewer: boolean,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'rounds');
  if (isClosedByViewer) {
    return t('closedEarlyBySelf');
  }
  const cleanName = closedEarlyByDisplayName?.trim();
  if (cleanName) {
    return t('closedEarlyByOther', { name: cleanName });
  }
  return t('closedEarlyGeneric');
}
