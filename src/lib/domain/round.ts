import { DEFAULT_LOCALE, intlLocale, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { formatDecimal, formatScore, isValidScore, MAX_SCORE, MIN_SCORE } from './score';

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
export const POLEMICA_MIN_RATINGS = 3;
export const POLEMICA_STDDEV_THRESHOLD = 1.8;
export const ROUND_TRACKLIST_PREVIEW_COUNT = 3;
export const ROUND_TRACKLIST_FULL_THRESHOLD = 6;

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
 * Orders revealed round reviews from highest score to lowest score,
 * preserving input order on ties (stable sort) without mutating the input array.
 */
export function sortRoundReviewsDescending<T extends { score: number }>(
  entries: readonly T[],
): T[] {
  return [...entries].sort((a, b) => b.score - a.score);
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

const ALL_RATED_REVEAL_CAP_MS = 24 * 60 * 60 * 1000;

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
  // The database caps closes_at at its own now() + 24h; an app clock slightly behind it would
  // otherwise round the countdown up to "25 horas".
  const closesAtMs = Date.parse(closesAtIso);
  const maxClosesAtMs = nowMs + ALL_RATED_REVEAL_CAP_MS;
  const cappedClosesAtIso =
    Number.isFinite(closesAtMs) && closesAtMs > maxClosesAtMs
      ? new Date(maxClosesAtMs).toISOString()
      : closesAtIso;
  const timeLeft = formatTimeLeftPtBr(cappedClosesAtIso, nowMs, locale);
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

const ROUND_DETAIL_RAIL_PATH_RE = /^\/grupos\/[^/]+\/rodadas\/[1-9]\d*\/?$/;

/** True only on `/grupos/[id]/rodadas/[number]` (with a positive integer round number). */
export function isRoundDetailRailPath(pathname: string | null | undefined): boolean {
  if (!pathname) {
    return false;
  }
  return ROUND_DETAIL_RAIL_PATH_RE.test(pathname);
}

/**
 * Formats the compact state chip rendered in the round hero:
 * - awaiting_pick: "esperando escolha" / "awaiting pick"
 * - open: "aberta · fecha em 2 dias" / "open · closes in 2 days" (or "aberta" / "open")
 * - closed: "fechada" / "closed"
 */
export function formatRoundStatusChip(options: {
  state: RoundState;
  closesAt: string | null;
  nowMs?: number;
  locale?: Locale;
}): string {
  const locale = options.locale ?? DEFAULT_LOCALE;
  const t = getTranslator(locale, 'rounds');
  if (options.state === 'awaiting_pick') {
    return t('chipAwaitingPick');
  }
  if (options.state === 'closed') {
    return t('chipClosed');
  }

  if (options.closesAt) {
    const tCommon = getTranslator(locale, 'common');
    const timeLeft = formatTimeLeftPtBr(options.closesAt, options.nowMs ?? Date.now(), locale);
    if (timeLeft !== tCommon('timeLeftNow') && timeLeft !== tCommon('timeLeftUnavailable')) {
      return t('chipOpenClosesIn', { time: timeLeft });
    }
  }
  return t('chipOpen');
}

/**
 * Formats the pending-members list ("falta Rafa" / "faltam você e Rafa"),
 * putting the signed-in viewer first as "você" / "you" when they are among the pending members.
 */
export function formatMissingMembersLabel(
  pendingMembers: readonly { userId: string; displayName: string }[],
  viewerId: string | null,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  if (pendingMembers.length === 0) {
    return null;
  }
  const t = getTranslator(locale, 'rounds');
  const names = [
    ...pendingMembers
      .filter((m) => viewerId !== null && m.userId === viewerId)
      .map(() => t('youWord')),
    ...pendingMembers
      .filter((m) => viewerId === null || m.userId !== viewerId)
      .map((m) => m.displayName.trim())
      .filter((name) => name.length > 0),
  ];
  if (names.length === 0) {
    return null;
  }
  return t('missingMembers', { count: names.length, names: formatNameList(names, locale) });
}

/**
 * Round page tracklist preview: albums with <= 6 tracks appear in full; longer albums
 * show 3 tracks until expanded with "Ver todas as N".
 */
export function getRoundPreviewTracks<T>(
  tracks: readonly T[],
  expanded: boolean,
): { visible: T[]; hiddenCount: number; isTruncated: boolean } {
  if (expanded || tracks.length <= ROUND_TRACKLIST_FULL_THRESHOLD) {
    return {
      visible: [...tracks],
      hiddenCount: 0,
      isTruncated: false,
    };
  }

  return {
    visible: tracks.slice(0, ROUND_TRACKLIST_PREVIEW_COUNT),
    hiddenCount: tracks.length - ROUND_TRACKLIST_PREVIEW_COUNT,
    isTruncated: true,
  };
}

export interface FaceRulerInputPoint {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  score: number;
  isViewer: boolean;
}

export interface FaceRulerPositionedPoint extends FaceRulerInputPoint {
  /** Horizontal position along [axisMin, axisMax] as a percentage (0..100). */
  xPercent: number;
  /** Vertical stack index (0 = closest to the axis) when multiple members share a score. */
  stackIndex: number;
  /** Total faces stacked at this exact score. */
  stackSize: number;
}

export interface FaceRulerLayout {
  axisMin: number;
  axisMax: number;
  ticks: number[];
  points: FaceRulerPositionedPoint[];
  meanPercent: number | null;
  maxStack: number;
  summaryText: string;
}

/**
 * Computes the dynamic relevant-range axis (e.g. 5..10), evenly spaced integer ticks,
 * horizontal positions, vertical collision stacking (viewer closest to axis), mean marker
 * position, and localized screen-reader summary for the round face ruler.
 */
export function computeFaceRulerLayout(
  inputPoints: readonly FaceRulerInputPoint[],
  mean: number | null,
  stdDev: number | null = null,
  locale: Locale = DEFAULT_LOCALE,
): FaceRulerLayout {
  const validPoints = inputPoints.filter((point) => isValidScore(point.score));
  const collatorLocale = intlLocale(locale);
  const tMatch = getTranslator(locale, 'match');

  if (validPoints.length === 0) {
    return {
      axisMin: MIN_SCORE,
      axisMax: MAX_SCORE,
      ticks: [0, 2, 4, 6, 8, 10],
      points: [],
      meanPercent: null,
      maxStack: 0,
      summaryText: tMatch('dotPlotSummaryEmpty'),
    };
  }

  let minScore = validPoints[0]!.score;
  let maxScore = validPoints[0]!.score;
  for (const point of validPoints) {
    if (point.score < minScore) {
      minScore = point.score;
    }
    if (point.score > maxScore) {
      maxScore = point.score;
    }
  }

  const rawMin = Math.floor(minScore);
  const rawMax = Math.ceil(maxScore);
  let axisMin: number;
  let axisMax: number;

  if (rawMax - rawMin < 2) {
    axisMin = Math.max(MIN_SCORE, rawMin - 1);
    axisMax = Math.min(MAX_SCORE, rawMax + 1);
    if (axisMax - axisMin < 2) {
      if (axisMin === MIN_SCORE) {
        axisMax = Math.min(MAX_SCORE, axisMin + 2);
      } else {
        axisMin = Math.max(MIN_SCORE, axisMax - 2);
      }
    }
  } else {
    axisMin = Math.max(MIN_SCORE, rawMin);
    axisMax = Math.min(MAX_SCORE, rawMax);
  }

  let span = axisMax - axisMin;
  if (span > 6 && span % 2 === 1) {
    if (axisMin > MIN_SCORE) {
      axisMin -= 1;
    } else if (axisMax < MAX_SCORE) {
      axisMax += 1;
    }
    span = axisMax - axisMin;
  }

  const step = span > 6 ? 2 : 1;
  const ticks: number[] = [];
  for (let tick = axisMin; tick <= axisMax; tick += step) {
    ticks.push(tick);
  }
  if (ticks[ticks.length - 1] !== axisMax) {
    ticks.push(axisMax);
  }

  const toPercent = (value: number): number => {
    const clamped = Math.min(axisMax, Math.max(axisMin, value));
    return ((clamped - axisMin) / (axisMax - axisMin)) * 100;
  };

  const groupsByScore = new Map<number, FaceRulerInputPoint[]>();
  for (const point of validPoints) {
    const bucket = groupsByScore.get(point.score);
    if (bucket) {
      bucket.push(point);
    } else {
      groupsByScore.set(point.score, [point]);
    }
  }

  const sortedScores = Array.from(groupsByScore.keys()).sort((a, b) => a - b);
  const points: FaceRulerPositionedPoint[] = [];
  let maxStack = 0;

  for (const score of sortedScores) {
    const group = groupsByScore.get(score) ?? [];
    group.sort((a, b) => {
      if (a.isViewer !== b.isViewer) {
        return a.isViewer ? -1 : 1;
      }
      return a.displayName.localeCompare(b.displayName, collatorLocale);
    });

    const xPercent = toPercent(score);
    const stackSize = group.length;
    if (stackSize > maxStack) {
      maxStack = stackSize;
    }

    for (let stackIndex = 0; stackIndex < group.length; stackIndex += 1) {
      const point = group[stackIndex]!;
      points.push({
        ...point,
        xPercent,
        stackIndex,
        stackSize,
      });
    }
  }

  const meanPercent = mean !== null && Number.isFinite(mean) ? toPercent(mean) : null;

  const sortedByScoreDesc = [...points].sort(
    (a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName, collatorLocale),
  );
  const parts = sortedByScoreDesc.map((point) => {
    const formattedScore = formatScore(point.score);
    const label = point.isViewer
      ? tMatch('dotPlotViewerName', { name: point.displayName })
      : point.displayName;
    return `${label}: ${formattedScore}`;
  });

  const headerParts: string[] = [];
  if (mean !== null && Number.isFinite(mean)) {
    headerParts.push(tMatch('dotPlotSummaryMean', { mean: formatDecimal(mean) }));
  }
  if (stdDev !== null && Number.isFinite(stdDev) && stdDev >= 0 && points.length >= 2) {
    const stdText =
      stdDev + 1e-9 >= POLEMICA_STDDEV_THRESHOLD
        ? tMatch('stdDevDivided')
        : stdDev < 1.0
          ? tMatch('stdDevSimilar')
          : tMatch('stdDevMixed');
    headerParts.push(stdText);
  }

  const prefix = headerParts.length > 0 ? `${headerParts.join(', ')}. ` : '';
  const summaryText = tMatch('dotPlotSummaryScores', { prefix, parts: parts.join('; ') });

  return {
    axisMin,
    axisMax,
    ticks,
    points,
    meanPercent,
    maxStack,
    summaryText,
  };
}

export interface GroupTrackAverage {
  averageScore: number;
  ratingCount: number;
}

/**
 * Aggregates per-track group averages strictly from current group members' valid ratings.
 * Never called while a round is blind.
 */
export function summarizeGroupTrackAverages(
  rows: readonly { userId: string; trackId: string; score: number }[],
  memberIds: readonly string[],
): Record<string, GroupTrackAverage> {
  if (rows.length === 0 || memberIds.length === 0) {
    return {};
  }

  const memberSet = new Set(memberIds);
  const agg = new Map<string, { sum: number; count: number }>();

  for (const row of rows) {
    if (!memberSet.has(row.userId) || !isValidScore(row.score)) {
      continue;
    }
    const current = agg.get(row.trackId) ?? { sum: 0, count: 0 };
    current.sum += row.score;
    current.count += 1;
    agg.set(row.trackId, current);
  }

  const result: Record<string, GroupTrackAverage> = {};
  for (const [trackId, { sum, count }] of agg.entries()) {
    if (count > 0) {
      result[trackId] = {
        averageScore: sum / count,
        ratingCount: count,
      };
    }
  }
  return result;
}

export type NextRoundNotice =
  | { kind: 'your_turn'; roundNumber: number }
  | { kind: 'other_turn'; roundNumber: number; pickerName: string }
  | { kind: 'waiting_pick'; roundNumber: number }
  | { kind: 'started'; roundNumber: number }
  | { kind: 'predicted'; pickerName: string; isViewer: boolean };

/**
 * Resolves the post-round notice shown below a closed round's header.
 * Reads the real `number + 1` round first (so historical closed rounds never show a stale
 * rotation prediction) and falls back to `predictedPicker` only when the next round does not exist yet.
 * When that lookup failed (`'unknown'`) there is no notice at all: the prediction could be wrong.
 */
export function resolveNextRoundNotice(input: {
  state: RoundState;
  viewerId: string;
  roundsEnabled: boolean;
  nextRound:
    | {
        number: number;
        state: RoundState;
        pickerId: string | null;
        pickerName: string | null;
      }
    | 'unknown'
    | null;
  predictedPicker: { userId: string; displayName: string } | null;
}): NextRoundNotice | null {
  if (input.state !== 'closed' || !input.roundsEnabled || input.nextRound === 'unknown') {
    return null;
  }

  if (input.nextRound) {
    if (input.nextRound.state !== 'awaiting_pick') {
      return { kind: 'started', roundNumber: input.nextRound.number };
    }
    if (input.nextRound.pickerId === input.viewerId) {
      return { kind: 'your_turn', roundNumber: input.nextRound.number };
    }
    const cleanPickerName = input.nextRound.pickerName?.trim();
    if (cleanPickerName) {
      return {
        kind: 'other_turn',
        roundNumber: input.nextRound.number,
        pickerName: cleanPickerName,
      };
    }
    return { kind: 'waiting_pick', roundNumber: input.nextRound.number };
  }

  if (input.predictedPicker) {
    const cleanPredictedName = input.predictedPicker.displayName.trim();
    const isViewer = input.predictedPicker.userId === input.viewerId;
    if (isViewer || cleanPredictedName) {
      return {
        kind: 'predicted',
        pickerName: cleanPredictedName,
        isViewer,
      };
    }
  }

  return null;
}
