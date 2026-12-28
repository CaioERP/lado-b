export type RoundState = 'awaiting_pick' | 'open' | 'closed';

export interface RoundRecord {
  albumId: string | null;
  pickerId: string | null;
  pickerDeadline: string;
  opensAt: string | null;
  closesAt: string | null;
  closedEarlyBy: string | null;
}

export interface RoundRow {
  album_id: string | null;
  picker_id: string | null;
  picker_deadline: string;
  opens_at: string | null;
  closes_at: string | null;
  closed_early_by: string | null;
}

export function toRoundRecord(row: RoundRow): RoundRecord {
  return {
    albumId: row.album_id,
    pickerId: row.picker_id,
    pickerDeadline: row.picker_deadline,
    opensAt: row.opens_at,
    closesAt: row.closes_at,
    closedEarlyBy: row.closed_early_by,
  };
}

/**
 * Derives the current state of a round from its timestamps and album pick.
 * - awaiting_pick: albumId is null (whether or not pickerDeadline has elapsed before advance)
 * - open: albumId is set, not closed early, and now < closesAt
 * - closed: albumId is set and (closedEarlyBy is set OR now >= closesAt)
 */
export function deriveRoundState(
  round: Pick<RoundRecord, 'albumId' | 'opensAt' | 'closesAt' | 'closedEarlyBy'>,
  nowMs: number = Date.now(),
): RoundState {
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

export interface RoundViewer {
  userId: string;
  canManageGroup?: boolean;
  hasReviewed?: boolean | null;
}

export type RoundViewerAction = 'pick' | 'wait_pick' | 'rate' | 'rated' | 'reveal';

export interface RoundStatus {
  state: RoundState;
  isViewerPicker: boolean;
  pickWindowOpen: boolean;
  canRate: boolean;
  canSeeScores: boolean;
  canCloseEarly: boolean;
  missedDeadline: boolean;
  action: RoundViewerAction;
}

export function canSeeRoundScores(state: RoundState, hasReviewed: boolean | null): boolean {
  return state === 'closed' || (state === 'open' && hasReviewed === true);
}

/**
 * Single owner of what a round means for a specific viewer: lifecycle state,
 * pick window, rating/visibility permissions, early-close permission, missed deadline,
 * and next action.
 */
export function resolveRoundStatus(
  round: RoundRecord,
  viewer: RoundViewer,
  nowMs: number = Date.now(),
): RoundStatus {
  const state = deriveRoundState(round, nowMs);
  const canManageGroup = viewer.canManageGroup ?? false;
  const hasReviewed = viewer.hasReviewed ?? null;
  const isViewerPicker = round.pickerId === viewer.userId;
  const pickWindowOpen =
    state === 'awaiting_pick' && !isPickerDeadlineExpired(round.pickerDeadline, nowMs);
  const canRate = state === 'open' && hasReviewed !== true;
  const canSeeScores = canSeeRoundScores(state, hasReviewed);
  const canCloseEarly = state === 'open' && (isViewerPicker || canManageGroup);
  const missedDeadline = state === 'closed' && hasReviewed === false;

  let action: RoundViewerAction;
  if (state === 'awaiting_pick') {
    action = pickWindowOpen && isViewerPicker ? 'pick' : 'wait_pick';
  } else if (state === 'open') {
    action = hasReviewed === true ? 'rated' : 'rate';
  } else {
    action = 'reveal';
  }

  return {
    state,
    isViewerPicker,
    pickWindowOpen,
    canRate,
    canSeeScores,
    canCloseEarly,
    missedDeadline,
    action,
  };
}
