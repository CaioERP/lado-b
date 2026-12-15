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

export const REVEAL_CARD_DURATION_MS = 400;
export const REVEAL_CARD_STEP_MS = 380;
export const REVEAL_FINALE_DELAY_MS = 350;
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
): string {
  const timeLeft = formatTimeLeftPtBr(pickerDeadlineIso, nowMs);
  const who = isViewerPicker ? 'Sua vez de escolher' : `Vez de ${pickerDisplayName} escolher`;
  if (timeLeft === 'agora') {
    return `${who} · prazo encerrado`;
  }
  return `${who} · prazo em ${timeLeft}`;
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
 * Formats the round picker line in the header, switching to "Você escolheu"
 * when the signed-in viewer is the picker.
 */
export function formatRoundPickerLabel(
  pickerDisplayName: string,
  isViewerPicker: boolean,
  state: RoundState,
): string {
  if (state === 'awaiting_pick') {
    return isViewerPicker ? 'Sua vez de escolher' : `Escolha com ${pickerDisplayName}`;
  }
  return isViewerPicker ? 'Você escolheu' : `Escolhido por ${pickerDisplayName}`;
}

/**
 * Accessible status text for each member in the compact blind-round avatar strip.
 */
export function formatBlindMemberStatus(displayName: string, hasReviewed: boolean): string {
  return hasReviewed ? `${displayName} já avaliou` : `${displayName} ainda não`;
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
 * Computes deliberate staggered flip timings for "virar o disco" (400ms per card,
 * 380ms between cards by default). Under reduced motion, all delays and durations
 * collapse to 0ms.
 */
export function computeRevealStagger(
  count: number,
  options?: {
    stepMs?: number;
    cardDurationMs?: number;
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

  const stepMs = Math.max(0, Math.trunc(options?.stepMs ?? REVEAL_CARD_STEP_MS));
  const durationMs = Math.max(100, Math.trunc(options?.cardDurationMs ?? REVEAL_CARD_DURATION_MS));

  return Array.from({ length: safeCount }, (_, index) => ({
    index,
    delayMs: index * stepMs,
    durationMs,
  }));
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

function formatNameListPtBr(names: readonly string[]): string {
  if (names.length === 0) {
    return '';
  }
  if (names.length === 1) {
    return names[0]!;
  }
  if (names.length <= 4) {
    return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
  }
  return `${names.slice(0, 3).join(', ')} e mais ${names.length - 3}`;
}

/**
 * Builds the pt-BR confirmation description shown before closing an open round early.
 */
export function formatCloseRoundEarlyConfirmation(options: {
  pendingMemberNames: readonly string[];
  nextPickerName?: string | null;
  isViewerNextPicker?: boolean;
  roundsEnabled?: boolean;
}): string {
  const cleanPending = options.pendingMemberNames
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
  const roundsEnabled = options.roundsEnabled ?? true;
  const cleanNextPicker = options.nextPickerName?.trim() || null;

  if (cleanPending.length === 0) {
    const nextTurnClause =
      roundsEnabled && (options.isViewerNextPicker || cleanNextPicker)
        ? options.isViewerNextPicker
          ? ' e a vez de escolher passa para você'
          : ` e a vez de escolher passa para ${cleanNextPicker}`
        : '';
    return `Todo mundo já avaliou. Ao encerrar, as notas são reveladas agora${nextTurnClause}.`;
  }

  const missingPrefix =
    cleanPending.length === 1
      ? `Falta 1 nota: ${formatNameListPtBr(cleanPending)}.`
      : `Faltam ${cleanPending.length} notas: ${formatNameListPtBr(cleanPending)}.`;

  const nextTurnClause = roundsEnabled
    ? options.isViewerNextPicker
      ? ' e a vez de escolher passa para você'
      : cleanNextPicker
        ? ` e a vez de escolher passa para ${cleanNextPicker}`
        : ' e a vez de escolher passa para o próximo do rodízio'
    : '';

  return `${missingPrefix} Ao encerrar, as notas são reveladas para todo mundo${nextTurnClause}.`;
}

/**
 * Builds the pt-BR countdown notice shown on an open round once every member has rated
 * (`all_rated_at` is set), capping the reveal to at most 24h from the last rating.
 */
export function formatAllRatedCountdownLabel(
  closesAtIso: string,
  canCloseEarly: boolean,
  nowMs: number = Date.now(),
): string {
  const timeLeft = formatTimeLeftPtBr(closesAtIso, nowMs);
  const earlySuffix = canCloseEarly ? ' — ou agora, se você encerrar' : '';

  if (timeLeft === 'agora' || timeLeft === 'indisponível') {
    return `Todo mundo avaliou. As notas serão reveladas em breve${earlySuffix}.`;
  }

  if (timeLeft === 'menos de 1 min') {
    return `Todo mundo avaliou. As notas serão reveladas em menos de 1 min${earlySuffix}.`;
  }

  const expandedTimeLeft = timeLeft.endsWith(' h')
    ? timeLeft === '1 h'
      ? '1 hora'
      : `${timeLeft.slice(0, -2)} horas`
    : timeLeft;

  return `Todo mundo avaliou. As notas serão reveladas em até ${expandedTimeLeft}${earlySuffix}.`;
}

/**
 * Builds the subtle attribution line shown on a closed round that was manually closed early.
 */
export function formatClosedEarlyByLabel(
  closedEarlyByDisplayName: string | null,
  isClosedByViewer: boolean,
): string {
  if (isClosedByViewer) {
    return 'Encerrada antes do prazo por você';
  }
  const cleanName = closedEarlyByDisplayName?.trim();
  if (cleanName) {
    return `Encerrada antes do prazo por ${cleanName}`;
  }
  return 'Encerrada antes do prazo';
}
