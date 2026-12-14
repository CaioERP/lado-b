export type RoundState = 'awaiting_pick' | 'open' | 'closed';

export interface RoundTimestamps {
  albumId: string | null;
  pickerDeadline: string;
  opensAt: string | null;
  closesAt: string | null;
}

export const REVEAL_TOTAL_BUDGET_MS = 600;
export const REVEAL_CARD_DURATION_MS = 320;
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
 * Computes staggered flip timing for "virar o disco" so the entire sequence finishes
 * in ~600ms total regardless of member count. Under reduced motion, all delays and
 * durations collapse to 0ms.
 */
export function computeRevealStagger(
  count: number,
  options?: {
    totalMs?: number;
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

  const totalMs = Math.max(100, Math.trunc(options?.totalMs ?? REVEAL_TOTAL_BUDGET_MS));
  const durationMs = Math.min(
    totalMs,
    Math.max(100, Math.trunc(options?.cardDurationMs ?? REVEAL_CARD_DURATION_MS)),
  );

  if (safeCount === 1) {
    return [{ index: 0, delayMs: 0, durationMs }];
  }

  const maxDelayMs = Math.max(0, totalMs - durationMs);
  const stepMs = maxDelayMs / (safeCount - 1);

  return Array.from({ length: safeCount }, (_, index) => ({
    index,
    delayMs: Math.round(index * stepMs),
    durationMs,
  }));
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
