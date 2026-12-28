import { describe, expect, it } from 'vitest';
import {
  canSeeRoundScores,
  deriveRoundState,
  isPickerDeadlineExpired,
  resolveRoundStatus,
  toRoundRecord,
  type RoundRecord,
  type RoundRow,
  type RoundState,
} from './round-status';

describe('round-status', () => {
  const BASE_MS = Date.parse('2026-12-13T12:00:00.000Z');
  const ALBUM_ID = '00000000-0000-0000-0000-000000000001';
  const PICKER_ID = '00000000-0000-0000-0000-000000000010';
  const OTHER_ID = '00000000-0000-0000-0000-000000000020';
  const ADMIN_ID = '00000000-0000-0000-0000-000000000099';

  function record(overrides: Partial<RoundRecord> = {}): RoundRecord {
    return {
      albumId: null,
      pickerId: PICKER_ID,
      pickerDeadline: '2026-12-15T12:00:00.000Z',
      opensAt: null,
      closesAt: null,
      closedEarlyBy: null,
      ...overrides,
    };
  }

  describe('toRoundRecord', () => {
    it('maps the six snake_case round columns into a RoundRecord', () => {
      const row: RoundRow = {
        album_id: ALBUM_ID,
        picker_id: PICKER_ID,
        picker_deadline: '2026-12-13T18:00:00.000Z',
        opens_at: '2026-12-11T12:00:00.000Z',
        closes_at: '2026-12-18T12:00:00.000Z',
        closed_early_by: ADMIN_ID,
      };

      expect(toRoundRecord(row)).toEqual({
        albumId: ALBUM_ID,
        pickerId: PICKER_ID,
        pickerDeadline: '2026-12-13T18:00:00.000Z',
        opensAt: '2026-12-11T12:00:00.000Z',
        closesAt: '2026-12-18T12:00:00.000Z',
        closedEarlyBy: ADMIN_ID,
      });
    });
  });

  describe('deriveRoundState', () => {
    it('returns awaiting_pick when albumId is null', () => {
      expect(
        deriveRoundState(
          record({
            albumId: null,
            pickerDeadline: '2026-12-15T12:00:00.000Z',
            opensAt: null,
            closesAt: null,
          }),
          BASE_MS,
        ),
      ).toBe('awaiting_pick');
    });

    it('returns open when albumId is set and now < closesAt', () => {
      expect(
        deriveRoundState(
          record({
            albumId: ALBUM_ID,
            pickerDeadline: '2026-12-13T18:00:00.000Z',
            opensAt: '2026-12-11T12:00:00.000Z',
            closesAt: '2026-12-18T12:00:00.000Z',
          }),
          BASE_MS,
        ),
      ).toBe('open');
    });

    it('returns closed at and after closesAt boundary or when closedEarlyBy is set', () => {
      const round = record({
        albumId: ALBUM_ID,
        pickerDeadline: '2026-12-10T12:00:00.000Z',
        opensAt: '2026-12-06T12:00:00.000Z',
        closesAt: '2026-12-13T12:00:00.000Z',
      });

      expect(deriveRoundState(round, BASE_MS)).toBe('closed');
      expect(deriveRoundState(round, BASE_MS + 1000)).toBe('closed');
      expect(deriveRoundState(round, BASE_MS - 1000)).toBe('open');
      expect(deriveRoundState({ ...round, closedEarlyBy: ADMIN_ID }, BASE_MS - 1000)).toBe(
        'closed',
      );
    });
  });

  describe('isPickerDeadlineExpired', () => {
    it('detects expired picker deadlines cleanly', () => {
      expect(isPickerDeadlineExpired('2026-12-13T12:00:00.000Z', BASE_MS)).toBe(true);
      expect(isPickerDeadlineExpired('2026-12-13T11:59:59.000Z', BASE_MS)).toBe(true);
      expect(isPickerDeadlineExpired('2026-12-13T12:00:01.000Z', BASE_MS)).toBe(false);
    });
  });

  describe('resolveRoundStatus', () => {
    it('allows only picker or group managers to close an open round early', () => {
      const openRound = record({
        albumId: ALBUM_ID,
        opensAt: '2026-12-11T12:00:00.000Z',
        closesAt: '2026-12-18T12:00:00.000Z',
      });
      const closedRound = record({
        albumId: ALBUM_ID,
        opensAt: '2026-12-06T12:00:00.000Z',
        closesAt: '2026-12-13T12:00:00.000Z',
      });
      const awaitingRound = record();

      expect(
        resolveRoundStatus(openRound, { userId: PICKER_ID, canManageGroup: false }, BASE_MS)
          .canCloseEarly,
      ).toBe(true);
      expect(
        resolveRoundStatus(openRound, { userId: OTHER_ID, canManageGroup: true }, BASE_MS)
          .canCloseEarly,
      ).toBe(true);
      expect(
        resolveRoundStatus(openRound, { userId: OTHER_ID, canManageGroup: false }, BASE_MS)
          .canCloseEarly,
      ).toBe(false);
      expect(
        resolveRoundStatus(closedRound, { userId: PICKER_ID, canManageGroup: true }, BASE_MS)
          .canCloseEarly,
      ).toBe(false);
      expect(
        resolveRoundStatus(awaitingRound, { userId: PICKER_ID, canManageGroup: true }, BASE_MS)
          .canCloseEarly,
      ).toBe(false);
    });

    it('resolves awaiting_pick for picker before deadline, at deadline, and for non-picker', () => {
      const futurePick = record({
        pickerDeadline: '2026-12-13T18:00:00.000Z',
      });

      expect(resolveRoundStatus(futurePick, { userId: PICKER_ID }, BASE_MS)).toEqual({
        state: 'awaiting_pick',
        isViewerPicker: true,
        pickWindowOpen: true,
        canRate: false,
        canSeeScores: false,
        canCloseEarly: false,
        missedDeadline: false,
        action: 'pick',
      });

      const exactDeadlinePick = record({
        pickerDeadline: '2026-12-13T12:00:00.000Z',
      });
      expect(resolveRoundStatus(exactDeadlinePick, { userId: PICKER_ID }, BASE_MS)).toEqual({
        state: 'awaiting_pick',
        isViewerPicker: true,
        pickWindowOpen: false,
        canRate: false,
        canSeeScores: false,
        canCloseEarly: false,
        missedDeadline: false,
        action: 'wait_pick',
      });

      expect(resolveRoundStatus(futurePick, { userId: OTHER_ID }, BASE_MS)).toEqual({
        state: 'awaiting_pick',
        isViewerPicker: false,
        pickWindowOpen: true,
        canRate: false,
        canSeeScores: false,
        canCloseEarly: false,
        missedDeadline: false,
        action: 'wait_pick',
      });
    });

    it('resolves open rounds for hasReviewed false, true, and null', () => {
      const openRound = record({
        albumId: ALBUM_ID,
        opensAt: '2026-12-11T12:00:00.000Z',
        closesAt: '2026-12-18T12:00:00.000Z',
      });

      expect(
        resolveRoundStatus(openRound, { userId: OTHER_ID, hasReviewed: false }, BASE_MS),
      ).toEqual({
        state: 'open',
        isViewerPicker: false,
        pickWindowOpen: false,
        canRate: true,
        canSeeScores: false,
        canCloseEarly: false,
        missedDeadline: false,
        action: 'rate',
      });

      expect(
        resolveRoundStatus(openRound, { userId: OTHER_ID, hasReviewed: true }, BASE_MS),
      ).toEqual({
        state: 'open',
        isViewerPicker: false,
        pickWindowOpen: false,
        canRate: false,
        canSeeScores: true,
        canCloseEarly: false,
        missedDeadline: false,
        action: 'rated',
      });

      expect(
        resolveRoundStatus(openRound, { userId: OTHER_ID, hasReviewed: null }, BASE_MS),
      ).toEqual({
        state: 'open',
        isViewerPicker: false,
        pickWindowOpen: false,
        canRate: true,
        canSeeScores: false,
        canCloseEarly: false,
        missedDeadline: false,
        action: 'rate',
      });
    });

    it('resolves closed rounds, marking missedDeadline only when hasReviewed is strictly false', () => {
      const closedRound = record({
        albumId: ALBUM_ID,
        opensAt: '2026-12-06T12:00:00.000Z',
        closesAt: '2026-12-13T12:00:00.000Z',
      });

      expect(
        resolveRoundStatus(closedRound, { userId: OTHER_ID, hasReviewed: false }, BASE_MS),
      ).toEqual({
        state: 'closed',
        isViewerPicker: false,
        pickWindowOpen: false,
        canRate: false,
        canSeeScores: true,
        canCloseEarly: false,
        missedDeadline: true,
        action: 'reveal',
      });

      expect(
        resolveRoundStatus(closedRound, { userId: OTHER_ID, hasReviewed: null }, BASE_MS),
      ).toEqual({
        state: 'closed',
        isViewerPicker: false,
        pickWindowOpen: false,
        canRate: false,
        canSeeScores: true,
        canCloseEarly: false,
        missedDeadline: false,
        action: 'reveal',
      });

      expect(
        resolveRoundStatus(closedRound, { userId: OTHER_ID, hasReviewed: true }, BASE_MS),
      ).toEqual({
        state: 'closed',
        isViewerPicker: false,
        pickWindowOpen: false,
        canRate: false,
        canSeeScores: true,
        canCloseEarly: false,
        missedDeadline: false,
        action: 'reveal',
      });
    });

    it('treats rounds with closedEarlyBy set before closesAt as closed', () => {
      const earlyClosed = record({
        albumId: ALBUM_ID,
        opensAt: '2026-12-11T12:00:00.000Z',
        closesAt: '2026-12-18T12:00:00.000Z',
        closedEarlyBy: ADMIN_ID,
      });

      expect(
        resolveRoundStatus(
          earlyClosed,
          { userId: PICKER_ID, canManageGroup: true, hasReviewed: false },
          BASE_MS,
        ),
      ).toEqual({
        state: 'closed',
        isViewerPicker: true,
        pickWindowOpen: false,
        canRate: false,
        canSeeScores: true,
        canCloseEarly: false,
        missedDeadline: true,
        action: 'reveal',
      });
    });
  });

  describe('canSeeRoundScores', () => {
    it.each<[RoundState, boolean | null, boolean]>([
      ['closed', true, true],
      ['closed', false, true],
      ['closed', null, true],
      ['open', true, true],
      ['open', false, false],
      ['open', null, false],
      ['awaiting_pick', true, false],
      ['awaiting_pick', false, false],
      ['awaiting_pick', null, false],
    ])('state=%s, hasReviewed=%s -> %s', (state, hasReviewed, expected) => {
      expect(canSeeRoundScores(state, hasReviewed)).toBe(expected);
    });

    it('matches resolveRoundStatus().canSeeScores for the same inputs', () => {
      const roundsByState: Record<RoundState, RoundRecord> = {
        awaiting_pick: record({ albumId: null }),
        open: record({
          albumId: ALBUM_ID,
          opensAt: '2026-12-11T12:00:00.000Z',
          closesAt: '2026-12-18T12:00:00.000Z',
        }),
        closed: record({
          albumId: ALBUM_ID,
          opensAt: '2026-12-06T12:00:00.000Z',
          closesAt: '2026-12-13T12:00:00.000Z',
        }),
      };

      for (const state of ['awaiting_pick', 'open', 'closed'] as const) {
        for (const hasReviewed of [true, false, null] as const) {
          const status = resolveRoundStatus(
            roundsByState[state],
            { userId: OTHER_ID, hasReviewed },
            BASE_MS,
          );
          expect(status.canSeeScores).toBe(canSeeRoundScores(state, hasReviewed));
        }
      }
    });
  });
});
