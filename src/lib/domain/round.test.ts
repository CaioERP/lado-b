import { describe, expect, it } from 'vitest';
import {
  computeRevealStagger,
  deriveRoundState,
  formatMembersAlreadyRatedLabel,
  formatPickerTurnHeadline,
  formatRoundClosesLabel,
  formatRoundProgressLabel,
  formatTimeLeftPtBr,
  getRevealStorageKey,
  isPickerDeadlineExpired,
  isRoundControversial,
  REVEAL_CARD_DURATION_MS,
  REVEAL_TOTAL_BUDGET_MS,
} from './round';

describe('round domain helpers', () => {
  const BASE_MS = Date.parse('2026-12-13T12:00:00.000Z');

  describe('deriveRoundState', () => {
    it('returns awaiting_pick when albumId is null', () => {
      expect(
        deriveRoundState(
          {
            albumId: null,
            pickerDeadline: '2026-12-15T12:00:00.000Z',
            opensAt: null,
            closesAt: null,
          },
          BASE_MS,
        ),
      ).toBe('awaiting_pick');
    });

    it('returns open when albumId is set and now < closesAt', () => {
      expect(
        deriveRoundState(
          {
            albumId: '00000000-0000-0000-0000-000000000001',
            pickerDeadline: '2026-12-13T18:00:00.000Z',
            opensAt: '2026-12-11T12:00:00.000Z',
            closesAt: '2026-12-18T12:00:00.000Z',
          },
          BASE_MS,
        ),
      ).toBe('open');
    });

    it('returns closed at and after closesAt boundary', () => {
      const round = {
        albumId: '00000000-0000-0000-0000-000000000001',
        pickerDeadline: '2026-12-10T12:00:00.000Z',
        opensAt: '2026-12-06T12:00:00.000Z',
        closesAt: '2026-12-13T12:00:00.000Z',
      };

      expect(deriveRoundState(round, BASE_MS)).toBe('closed');
      expect(deriveRoundState(round, BASE_MS + 1000)).toBe('closed');
      expect(deriveRoundState(round, BASE_MS - 1000)).toBe('open');
    });

    it('detects expired picker deadlines cleanly', () => {
      expect(isPickerDeadlineExpired('2026-12-13T12:00:00.000Z', BASE_MS)).toBe(true);
      expect(isPickerDeadlineExpired('2026-12-13T11:59:59.000Z', BASE_MS)).toBe(true);
      expect(isPickerDeadlineExpired('2026-12-13T12:00:01.000Z', BASE_MS)).toBe(false);
    });
  });

  describe('pt-BR time-left and label formatting', () => {
    it('formats remaining durations in pt-BR across seconds, minutes, hours, and days', () => {
      expect(formatTimeLeftPtBr('2026-12-13T12:00:00.000Z', BASE_MS)).toBe('agora');
      expect(formatTimeLeftPtBr('2026-12-13T11:00:00.000Z', BASE_MS)).toBe('agora');
      expect(formatTimeLeftPtBr('2026-12-13T12:00:30.000Z', BASE_MS)).toBe('menos de 1 min');
      expect(formatTimeLeftPtBr('2026-12-13T12:45:00.000Z', BASE_MS)).toBe('45 min');
      expect(formatTimeLeftPtBr('2026-12-14T19:00:00.000Z', BASE_MS)).toBe('31 h');
      expect(formatTimeLeftPtBr('2026-12-18T12:00:00.000Z', BASE_MS)).toBe('5 dias');
      expect(formatTimeLeftPtBr('not-a-date', BASE_MS)).toBe('indisponível');
    });

    it('formats picker turn, round close, and progress labels', () => {
      expect(formatPickerTurnHeadline('Nina', false, '2026-12-14T19:00:00.000Z', BASE_MS)).toBe(
        'Vez de Nina escolher · prazo em 31 h',
      );
      expect(formatPickerTurnHeadline('Você', true, '2026-12-14T19:00:00.000Z', BASE_MS)).toBe(
        'Sua vez de escolher · prazo em 31 h',
      );
      expect(formatRoundClosesLabel('2026-12-18T12:00:00.000Z', BASE_MS)).toBe('Fecha em 5 dias');
      expect(formatRoundClosesLabel('2026-12-13T11:00:00.000Z', BASE_MS)).toBe('Rodada encerrada');
      expect(formatRoundProgressLabel(4, 6)).toBe('4 de 6 já avaliaram');
    });
  });

  describe('computeRevealStagger', () => {
    it('returns empty array for count <= 0', () => {
      expect(computeRevealStagger(0)).toEqual([]);
      expect(computeRevealStagger(-3)).toEqual([]);
    });

    it('finishes within the ~600ms budget for 1, 2, 4, 6, and 20 scores', () => {
      const single = computeRevealStagger(1);
      expect(single).toEqual([{ index: 0, delayMs: 0, durationMs: REVEAL_CARD_DURATION_MS }]);

      for (const count of [2, 4, 6, 12, 20]) {
        const timings = computeRevealStagger(count);
        expect(timings).toHaveLength(count);
        expect(timings[0]!.delayMs).toBe(0);

        for (let i = 1; i < timings.length; i += 1) {
          expect(timings[i]!.delayMs).toBeGreaterThanOrEqual(timings[i - 1]!.delayMs);
        }

        const last = timings[timings.length - 1]!;
        expect(last.delayMs + last.durationMs).toBe(REVEAL_TOTAL_BUDGET_MS);
      }
    });

    it('collapses all delays and durations to 0ms under prefers-reduced-motion', () => {
      const timings = computeRevealStagger(5, { reducedMotion: true });
      expect(timings).toEqual([
        { index: 0, delayMs: 0, durationMs: 0 },
        { index: 1, delayMs: 0, durationMs: 0 },
        { index: 2, delayMs: 0, durationMs: 0 },
        { index: 3, delayMs: 0, durationMs: 0 },
        { index: 4, delayMs: 0, durationMs: 0 },
      ]);
    });
  });

  describe('reveal storage key and controversy hint', () => {
    it('namespaces reveal storage key per viewer and round', () => {
      expect(getRevealStorageKey('user-a', 'round-1')).toBe('ladob:round-reveal:user-a:round-1');
    });

    it('flags controversy only with >= 3 ratings and high spread', () => {
      expect(isRoundControversial(2, 3.0)).toBe(false);
      expect(isRoundControversial(4, 1.2)).toBe(false);
      expect(isRoundControversial(4, null)).toBe(false);
      expect(isRoundControversial(4, 2.1)).toBe(true);
    });
  });

  describe('formatMembersAlreadyRatedLabel', () => {
    it('returns null when nobody rated', () => {
      expect(formatMembersAlreadyRatedLabel([])).toBeNull();
    });

    it('uses singular for one member', () => {
      expect(formatMembersAlreadyRatedLabel(['Ana'])).toBe('Ana já avaliou');
    });

    it('joins two or three names with "e"', () => {
      expect(formatMembersAlreadyRatedLabel(['Ana', 'Bruno'])).toBe('Ana e Bruno já avaliaram');
      expect(formatMembersAlreadyRatedLabel(['Ana', 'Bruno', 'Caio'])).toBe(
        'Ana, Bruno e Caio já avaliaram',
      );
    });

    it('collapses longer lists into "mais N"', () => {
      expect(formatMembersAlreadyRatedLabel(['Ana', 'Bruno', 'Caio', 'Duda'])).toBe(
        'Ana, Bruno e mais 2 já avaliaram',
      );
    });
  });
});
