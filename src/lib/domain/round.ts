export type RoundState = 'awaiting_pick' | 'open' | 'closed';

export interface RoundTimestamps {
  albumId: string | null;
  pickerDeadline: string;
  opensAt: string | null;
  closesAt: string | null;
}

export const REVEAL_CARD_DURATION_MS = 400;
export const REVEAL_CARD_STEP_MS = 380;
export const REVEAL_FINALE_DELAY_MS = 350;
export const POLEMICA_MIN_RATINGS = 3;
export const POLEMICA_STDDEV_THRESHOLD = 1.8;

/**
 * Derives the current state of a round from its timestamps and album pick.
 * - awaiting_pick: albumId is null (whether or not pickerDeadline has elapsed before advance)
 * - open: albumId is set and now < closesAt
 * - closed: albumId is set and now >= closesAt
 */
export function deriveRoundState(round: RoundTimestamps, nowMs: number = Date.now()): RoundState {
  if (!round.albumId || !round.opensAt || !round.closesAt) {
    return 'awaiting_pick';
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
 * Formats remaining duration until `targetIso` in concise Brazilian Portuguese.
 * Examples: "5 dias", "31 h", "45 min", "menos de 1 min", "agora".
 */
export function formatTimeLeftPtBr(targetIso: string, nowMs: number = Date.now()): string {
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) {
    return 'indisponível';
  }

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return 'agora';
  }

  const oneMinuteMs = 60_000;
  const oneHourMs = 3_600_000;
  const oneDayMs = 86_400_000;

  if (diffMs < oneMinuteMs) {
    return 'menos de 1 min';
  }

  if (diffMs < oneHourMs) {
    const minutes = Math.ceil(diffMs / oneMinuteMs);
    return `${minutes} min`;
  }

  if (diffMs < 48 * oneHourMs) {
    const hours = Math.ceil(diffMs / oneHourMs);
    return `${hours} h`;
  }

  const days = Math.ceil(diffMs / oneDayMs);
  return days === 1 ? '1 dia' : `${days} dias`;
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

export function formatRoundClosesLabel(closesAtIso: string, nowMs: number = Date.now()): string {
  const timeLeft = formatTimeLeftPtBr(closesAtIso, nowMs);
  if (timeLeft === 'agora') {
    return 'Rodada encerrada';
  }
  return `Fecha em ${timeLeft}`;
}

export function formatRoundProgressLabel(ratedCount: number, memberCount: number): string {
  const safeRated = Math.max(0, Math.trunc(ratedCount));
  const safeMembers = Math.max(0, Math.trunc(memberCount));
  return `${safeRated} de ${safeMembers} já avaliaram`;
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
export function formatMembersAlreadyRatedLabel(names: readonly string[]): string | null {
  if (names.length === 0) {
    return null;
  }
  if (names.length === 1) {
    return `${names[0]} já avaliou`;
  }
  if (names.length <= 3) {
    return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]} já avaliaram`;
  }
  return `${names[0]}, ${names[1]} e mais ${names.length - 2} já avaliaram`;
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
