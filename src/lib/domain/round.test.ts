import { describe, expect, it } from 'vitest';
import {
  canCloseRoundEarly,
  computeFaceRulerLayout,
  computeRevealStagger,
  computeRevealTotalDurationMs,
  deriveRoundState,
  findNextPickerInRotation,
  formatAllRatedCountdownLabel,
  formatBlindMemberStatus,
  formatClosedEarlyByLabel,
  formatCloseRoundEarlyConfirmation,
  formatMembersAlreadyRatedLabel,
  formatMissingMembersLabel,
  formatPickerTurnHeadline,
  formatRoundClosesLabel,
  formatRoundPickerLabel,
  formatRoundProgressLabel,
  formatRoundStatusChip,
  formatTimeLeftPtBr,
  getRoundPreviewTracks,
  isPickerDeadlineExpired,
  isRoundControversial,
  isRoundDetailRailPath,
  isScoreStrongDisagreement,
  POLEMICA_STDDEV_THRESHOLD,
  resolveNextRoundNotice,
  resolveRoundScoreTone,
  REVEAL_CARD_DURATION_MS,
  REVEAL_CARD_STEP_MS,
  REVEAL_INITIAL_DELAY_MS,
  REVEAL_LAST_CARD_EXTRA_PAUSE_MS,
  sortRoundReviewsDescending,
  summarizeGroupTrackAverages,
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
      expect(
        deriveRoundState(
          { ...round, closedEarlyBy: '00000000-0000-0000-0000-000000000099' },
          BASE_MS - 1000,
        ),
      ).toBe('closed');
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
      expect(formatRoundPickerLabel('Bia', false, 'closed')).toBe('Escolhido por Bia');
      expect(formatRoundPickerLabel('Bia', true, 'closed')).toBe('Você escolheu');
      expect(formatRoundPickerLabel('Bia', true, 'open')).toBe('Você escolheu');
      expect(formatRoundPickerLabel('Bia', false, 'awaiting_pick')).toBe('Escolha com Bia');
      expect(formatRoundPickerLabel('Bia', true, 'awaiting_pick')).toBe('Sua vez de escolher');
      expect(formatBlindMemberStatus('Bia', true)).toBe('Bia já avaliou');
      expect(formatBlindMemberStatus('Léo', false)).toBe('Léo ainda não');
    });
  });

  describe('computeRevealStagger and reveal ordering', () => {
    it('returns empty array for count <= 0', () => {
      expect(computeRevealStagger(0)).toEqual([]);
      expect(computeRevealStagger(-3)).toEqual([]);
      expect(computeRevealTotalDurationMs([])).toBe(0);
    });

    it('uses deliberate 700–900ms flips, 900–1200ms steps, initial beat, and extra pause before the last card', () => {
      expect(REVEAL_INITIAL_DELAY_MS).toBeGreaterThanOrEqual(250);
      expect(REVEAL_CARD_DURATION_MS).toBeGreaterThanOrEqual(700);
      expect(REVEAL_CARD_DURATION_MS).toBeLessThanOrEqual(900);
      expect(REVEAL_CARD_STEP_MS).toBeGreaterThanOrEqual(900);
      expect(REVEAL_CARD_STEP_MS).toBeLessThanOrEqual(1200);
      expect(REVEAL_LAST_CARD_EXTRA_PAUSE_MS).toBeGreaterThanOrEqual(400);

      // Single card: uses initial delay with no extra last-card pause.
      const single = computeRevealStagger(1);
      expect(single).toEqual([
        { index: 0, delayMs: REVEAL_INITIAL_DELAY_MS, durationMs: REVEAL_CARD_DURATION_MS },
      ]);
      expect(computeRevealTotalDurationMs(single)).toBe(
        REVEAL_INITIAL_DELAY_MS + REVEAL_CARD_DURATION_MS,
      );

      // Five animated cards (6-member round): steady stagger + longer suspense pause before the last card.
      const five = computeRevealStagger(5);
      expect(five).toHaveLength(5);
      expect(five[0]).toEqual({
        index: 0,
        delayMs: REVEAL_INITIAL_DELAY_MS,
        durationMs: REVEAL_CARD_DURATION_MS,
      });

      for (let i = 1; i < five.length - 1; i += 1) {
        expect(five[i]!.delayMs - five[i - 1]!.delayMs).toBe(REVEAL_CARD_STEP_MS);
        expect(five[i]!.durationMs).toBe(REVEAL_CARD_DURATION_MS);
      }

      const lastGap = five[4]!.delayMs - five[3]!.delayMs;
      expect(lastGap).toBe(REVEAL_CARD_STEP_MS + REVEAL_LAST_CARD_EXTRA_PAUSE_MS);
      expect(five[4]!.durationMs).toBe(REVEAL_CARD_DURATION_MS);

      const totalFiveMs = computeRevealTotalDurationMs(five);
      expect(totalFiveMs).toBe(
        REVEAL_INITIAL_DELAY_MS +
          4 * REVEAL_CARD_STEP_MS +
          REVEAL_LAST_CARD_EXTRA_PAUSE_MS +
          REVEAL_CARD_DURATION_MS,
      );
    });

    it('supports custom stagger options for compact previews', () => {
      const custom = computeRevealStagger(3, {
        initialDelayMs: 200,
        stepMs: 500,
        cardDurationMs: 650,
        lastCardExtraPauseMs: 300,
      });
      expect(custom).toEqual([
        { index: 0, delayMs: 200, durationMs: 650 },
        { index: 1, delayMs: 700, durationMs: 650 },
        { index: 2, delayMs: 1500, durationMs: 650 },
      ]);
      expect(computeRevealTotalDurationMs(custom)).toBe(2150);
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
      expect(computeRevealTotalDurationMs(timings)).toBe(0);
    });

    it('sorts round reviews highest score first while keeping ties stable', () => {
      const input = [
        { id: 'bia', score: 5.0 },
        { id: 'theo', score: 9.0 },
        { id: 'nina', score: 9.5 },
        { id: 'voce', score: 9.0 },
        { id: 'rafa', score: 9.5 },
      ];

      const sorted = sortRoundReviewsDescending(input);
      expect(sorted.map((item) => item.id)).toEqual(['nina', 'rafa', 'theo', 'voce', 'bia']);
      // Does not mutate the original array.
      expect(input[0]!.id).toBe('bia');
    });
  });

  describe('controversy and strong disagreement tone', () => {
    it('flags controversy only with >= 3 ratings and high spread', () => {
      expect(isRoundControversial(2, 3.0)).toBe(false);
      expect(isRoundControversial(4, 1.2)).toBe(false);
      expect(isRoundControversial(4, null)).toBe(false);
      expect(isRoundControversial(4, 2.1)).toBe(true);
    });

    it('flags individual strong disagreement using the exact polêmica threshold', () => {
      // Below min ratings (< 3): never conflict
      expect(isScoreStrongDisagreement(2.0, 6.0, 2)).toBe(false);
      expect(isScoreStrongDisagreement(2.0, null, 6)).toBe(false);

      // Exact boundary at POLEMICA_STDDEV_THRESHOLD (1.8)
      expect(isScoreStrongDisagreement(7.0 - POLEMICA_STDDEV_THRESHOLD, 7.0, 3)).toBe(true);
      expect(isScoreStrongDisagreement(7.0 + POLEMICA_STDDEV_THRESHOLD, 7.0, 3)).toBe(true);
      expect(isScoreStrongDisagreement(7.0 - POLEMICA_STDDEV_THRESHOLD + 0.01, 7.0, 3)).toBe(false);

      // Round 4 (In Rainbows): mean ~8.583, Bia 5.0 is conflict, Nina 9.5 is mine, Rafa 9.5 is other
      const r4Mean = (9.5 + 9.5 + 9.5 + 9.0 + 9.0 + 5.0) / 6;
      expect(
        resolveRoundScoreTone({ score: 5.0, mean: r4Mean, ratingCount: 6, isViewer: false }),
      ).toBe('conflict');
      expect(
        resolveRoundScoreTone({ score: 9.5, mean: r4Mean, ratingCount: 6, isViewer: true }),
      ).toBe('mine');
      expect(
        resolveRoundScoreTone({ score: 9.5, mean: r4Mean, ratingCount: 6, isViewer: false }),
      ).toBe('other');

      // Round 3 (BRAT): mean ~6.333, Léo 3.5 and Bia 9.5 are both conflict
      const r3Mean = (9.5 + 7.5 + 7.0 + 5.5 + 5.0 + 3.5) / 6;
      expect(
        resolveRoundScoreTone({ score: 3.5, mean: r3Mean, ratingCount: 6, isViewer: false }),
      ).toBe('conflict');
      expect(
        resolveRoundScoreTone({ score: 9.5, mean: r3Mean, ratingCount: 6, isViewer: false }),
      ).toBe('conflict');
      expect(
        resolveRoundScoreTone({ score: 5.0, mean: r3Mean, ratingCount: 6, isViewer: false }),
      ).toBe('other');
      expect(
        resolveRoundScoreTone({ score: 7.5, mean: r3Mean, ratingCount: 6, isViewer: true }),
      ).toBe('mine');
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

    it('formats already-rated member lists in English', () => {
      expect(formatMembersAlreadyRatedLabel([], 'en')).toBeNull();
      expect(formatMembersAlreadyRatedLabel(['Ana'], 'en')).toBe('Ana already rated');
      expect(formatMembersAlreadyRatedLabel(['Ana', 'Bruno'], 'en')).toBe(
        'Ana and Bruno already rated',
      );
      expect(formatMembersAlreadyRatedLabel(['Ana', 'Bruno', 'Caio'], 'en')).toBe(
        'Ana, Bruno and Caio already rated',
      );
      expect(formatMembersAlreadyRatedLabel(['Ana', 'Bruno', 'Caio', 'Duda'], 'en')).toBe(
        'Ana, Bruno, and 2 more already rated',
      );
    });
  });

  describe('round close early helpers', () => {
    it('allows only picker or group managers to close an open round early', () => {
      expect(
        canCloseRoundEarly({ state: 'open', isViewerPicker: true, canManageGroup: false }),
      ).toBe(true);
      expect(
        canCloseRoundEarly({ state: 'open', isViewerPicker: false, canManageGroup: true }),
      ).toBe(true);
      expect(
        canCloseRoundEarly({ state: 'open', isViewerPicker: false, canManageGroup: false }),
      ).toBe(false);
      expect(
        canCloseRoundEarly({ state: 'closed', isViewerPicker: true, canManageGroup: true }),
      ).toBe(false);
      expect(
        canCloseRoundEarly({ state: 'awaiting_pick', isViewerPicker: true, canManageGroup: true }),
      ).toBe(false);
    });

    it('finds the next picker in rotation order and wraps around to the first member', () => {
      const members = [
        { userId: 'u1', displayName: 'Nina', rotationOrder: 1 },
        { userId: 'u2', displayName: 'Rafa', rotationOrder: 2 },
        { userId: 'u3', displayName: 'Bia', rotationOrder: 3 },
      ];

      expect(findNextPickerInRotation(members, 'u1', 1)?.displayName).toBe('Rafa');
      expect(findNextPickerInRotation(members, 'u3', 3)?.displayName).toBe('Nina');
      expect(findNextPickerInRotation(members, 'u2', null)?.displayName).toBe('Bia');
      expect(findNextPickerInRotation([], 'u1', 1)).toBeNull();
    });

    it('formats close-early confirmation for missing members and when everyone already rated', () => {
      expect(
        formatCloseRoundEarlyConfirmation({
          pendingMemberNames: ['Léo'],
          nextPickerName: 'Bia',
        }),
      ).toBe(
        'Falta 1 nota: Léo. Ao encerrar, as notas são reveladas para todo mundo e a vez de escolher passa para Bia.',
      );

      expect(
        formatCloseRoundEarlyConfirmation({
          pendingMemberNames: ['Léo', 'Davi'],
        }),
      ).toBe(
        'Faltam 2 notas: Léo e Davi. Ao encerrar, as notas são reveladas para todo mundo e a vez de escolher passa para o próximo do rodízio.',
      );

      expect(
        formatCloseRoundEarlyConfirmation({
          pendingMemberNames: ['Léo', 'Davi', 'Bia', 'Theo', 'Rafa'],
          nextPickerName: 'Nina',
          isViewerNextPicker: true,
        }),
      ).toBe(
        'Faltam 5 notas: Léo, Davi, Bia e mais 2. Ao encerrar, as notas são reveladas para todo mundo e a vez de escolher passa para você.',
      );

      expect(
        formatCloseRoundEarlyConfirmation({
          pendingMemberNames: ['Léo', 'Davi'],
          roundsEnabled: false,
        }),
      ).toBe('Faltam 2 notas: Léo e Davi. Ao encerrar, as notas são reveladas para todo mundo.');

      expect(
        formatCloseRoundEarlyConfirmation({
          pendingMemberNames: [],
        }),
      ).toBe('Todo mundo já avaliou. Ao encerrar, as notas são reveladas agora.');

      expect(
        formatCloseRoundEarlyConfirmation({
          pendingMemberNames: [],
          nextPickerName: 'Rafa',
        }),
      ).toBe(
        'Todo mundo já avaliou. Ao encerrar, as notas são reveladas agora e a vez de escolher passa para Rafa.',
      );
    });

    it('formats the all-rated countdown notice for members and for users who can close early', () => {
      expect(formatAllRatedCountdownLabel('2026-12-14T12:00:00.000Z', false, BASE_MS)).toBe(
        'Todo mundo avaliou. As notas serão reveladas em até 24 horas.',
      );
      expect(formatAllRatedCountdownLabel('2026-12-14T12:00:00.000Z', true, BASE_MS)).toBe(
        'Todo mundo avaliou. As notas serão reveladas em até 24 horas — ou agora, se você encerrar.',
      );
      expect(formatAllRatedCountdownLabel('2026-12-13T13:00:00.000Z', false, BASE_MS)).toBe(
        'Todo mundo avaliou. As notas serão reveladas em até 1 hora.',
      );
      expect(formatAllRatedCountdownLabel('2026-12-13T12:45:00.000Z', false, BASE_MS)).toBe(
        'Todo mundo avaliou. As notas serão reveladas em até 45 min.',
      );
      expect(formatAllRatedCountdownLabel('2026-12-13T12:00:20.000Z', true, BASE_MS)).toBe(
        'Todo mundo avaliou. As notas serão reveladas em menos de 1 min — ou agora, se você encerrar.',
      );
      expect(formatAllRatedCountdownLabel('2026-12-13T11:00:00.000Z', false, BASE_MS)).toBe(
        'Todo mundo avaliou. As notas serão reveladas em breve.',
      );
      // The reveal is capped at 24h after the last rating; an app clock slightly behind the
      // database (closes_at = db now + 24h) must not round up to "25 horas".
      expect(formatAllRatedCountdownLabel('2026-12-14T12:00:01.500Z', false, BASE_MS)).toBe(
        'Todo mundo avaliou. As notas serão reveladas em até 24 horas.',
      );
    });

    it('formats closed-early attribution for viewer, named user, and deleted profile', () => {
      expect(formatClosedEarlyByLabel('Nina', false)).toBe('Encerrada antes do prazo por Nina');
      expect(formatClosedEarlyByLabel('Nina', true)).toBe('Encerrada antes do prazo por você');
      expect(formatClosedEarlyByLabel(null, false)).toBe('Encerrada antes do prazo');
      expect(formatClosedEarlyByLabel('   ', false)).toBe('Encerrada antes do prazo');
    });

    it('formats round headlines, pickers, blind status, and close-early copy in English', () => {
      expect(
        formatPickerTurnHeadline('Nina', false, '2026-12-14T19:00:00.000Z', BASE_MS, 'en'),
      ).toBe('Nina’s turn to pick · due in 31h');
      expect(formatPickerTurnHeadline('You', true, '2026-12-13T11:00:00.000Z', BASE_MS, 'en')).toBe(
        'Your turn to pick · deadline passed',
      );
      expect(formatRoundPickerLabel('Bia', false, 'closed', 'en')).toBe('Picked by Bia');
      expect(formatRoundPickerLabel('Bia', true, 'closed', 'en')).toBe('Picked by you');
      expect(formatRoundPickerLabel('Bia', false, 'awaiting_pick', 'en')).toBe('Bia is picking');
      expect(formatBlindMemberStatus('Bia', true, 'en')).toBe('Bia has rated');
      expect(formatBlindMemberStatus('Léo', false, 'en')).toBe('Léo hasn’t rated yet');
      expect(formatMembersAlreadyRatedLabel(['Ana'], 'en')).toBe('Ana already rated');
      expect(formatMembersAlreadyRatedLabel(['Ana', 'Bruno'], 'en')).toBe(
        'Ana and Bruno already rated',
      );
      expect(formatMembersAlreadyRatedLabel(['Ana', 'Bruno', 'Caio', 'Duda'], 'en')).toBe(
        'Ana, Bruno, and 2 more already rated',
      );
      expect(
        formatCloseRoundEarlyConfirmation({
          pendingMemberNames: ['Léo'],
          nextPickerName: 'Bia',
          locale: 'en',
        }),
      ).toBe(
        '1 score missing: Léo. Closing reveals all scores to everyone and the pick moves to Bia.',
      );
      expect(
        formatCloseRoundEarlyConfirmation({
          pendingMemberNames: [],
          isViewerNextPicker: true,
          locale: 'en',
        }),
      ).toBe(
        'Everyone has rated. Closing reveals all scores now and it becomes your turn to pick.',
      );
      expect(formatAllRatedCountdownLabel('2026-12-14T12:00:00.000Z', true, BASE_MS, 'en')).toBe(
        'Everyone has rated. Scores will be revealed within 24 hours — or now if you close it.',
      );
      expect(formatAllRatedCountdownLabel('2026-12-13T13:00:00.000Z', false, BASE_MS, 'en')).toBe(
        'Everyone has rated. Scores will be revealed within 1 hour.',
      );
      expect(formatClosedEarlyByLabel('Nina', false, 'en')).toBe('Closed early by Nina');
      expect(formatClosedEarlyByLabel('Nina', true, 'en')).toBe('Closed early by you');
    });
  });

  describe('round rework helpers (rail path, status chip, missing members, preview tracks, face ruler, track averages)', () => {
    it('matches only round detail paths for the desktop right rail', () => {
      expect(isRoundDetailRailPath('/grupos/550e8400-e29b-41d4-a716-446655440000/rodadas/1')).toBe(
        true,
      );
      expect(isRoundDetailRailPath('/grupos/abc/rodadas/13/')).toBe(true);
      expect(isRoundDetailRailPath('/grupos/abc/rodadas/0')).toBe(false);
      expect(isRoundDetailRailPath('/grupos/abc/rodadas/foo')).toBe(false);
      expect(isRoundDetailRailPath('/grupos/abc/rodadas/1/extra')).toBe(false);
      expect(isRoundDetailRailPath('/grupos/abc')).toBe(false);
      expect(isRoundDetailRailPath('/grupos/abc/configuracoes')).toBe(false);
      expect(isRoundDetailRailPath(null)).toBe(false);
      expect(isRoundDetailRailPath(undefined)).toBe(false);
    });

    it('formats round status chips across states in pt-BR and en', () => {
      expect(
        formatRoundStatusChip({
          state: 'open',
          closesAt: '2026-12-15T12:00:00.000Z',
          nowMs: BASE_MS,
        }),
      ).toBe('aberta · fecha em 2 dias');
      expect(
        formatRoundStatusChip({
          state: 'open',
          closesAt: '2026-12-13T11:00:00.000Z',
          nowMs: BASE_MS,
        }),
      ).toBe('aberta');
      expect(formatRoundStatusChip({ state: 'closed', closesAt: null, nowMs: BASE_MS })).toBe(
        'fechada',
      );
      expect(
        formatRoundStatusChip({ state: 'awaiting_pick', closesAt: null, nowMs: BASE_MS }),
      ).toBe('esperando escolha');

      expect(
        formatRoundStatusChip({
          state: 'open',
          closesAt: '2026-12-15T12:00:00.000Z',
          nowMs: BASE_MS,
          locale: 'en',
        }),
      ).toBe('open · closes in 2 days');
      expect(
        formatRoundStatusChip({ state: 'closed', closesAt: null, nowMs: BASE_MS, locale: 'en' }),
      ).toBe('closed');
      expect(
        formatRoundStatusChip({
          state: 'awaiting_pick',
          closesAt: null,
          nowMs: BASE_MS,
          locale: 'en',
        }),
      ).toBe('awaiting pick');
    });

    it('formats missing members placing the viewer first as você/you', () => {
      expect(formatMissingMembersLabel([], 'u1')).toBeNull();
      expect(formatMissingMembersLabel([{ userId: 'u2', displayName: 'Rafa' }], 'u1')).toBe(
        'falta Rafa',
      );
      expect(
        formatMissingMembersLabel(
          [
            { userId: 'u2', displayName: 'Rafa' },
            { userId: 'u1', displayName: 'Nina' },
          ],
          'u1',
        ),
      ).toBe('faltam você e Rafa');
      expect(
        formatMissingMembersLabel(
          [
            { userId: 'u2', displayName: 'Rafa' },
            { userId: 'u1', displayName: 'Nina' },
          ],
          'u1',
          'en',
        ),
      ).toBe('waiting on you and Rafa');
      expect(
        formatMissingMembersLabel(
          [
            { userId: 'u2', displayName: 'Rafa' },
            { userId: 'u3', displayName: 'Léo' },
            { userId: 'u4', displayName: 'Bia' },
            { userId: 'u5', displayName: 'Theo' },
            { userId: 'u1', displayName: 'Nina' },
          ],
          'u1',
        ),
      ).toBe('faltam você, Rafa, Léo e mais 2');
    });

    it('previews 3 tracks when > 6 and shows full tracklist for <= 6', () => {
      const sixTracks = Array.from({ length: 6 }, (_, i) => ({ id: `t${i + 1}` }));
      expect(getRoundPreviewTracks(sixTracks, false)).toEqual({
        visible: sixTracks,
        hiddenCount: 0,
        isTruncated: false,
      });

      const tenTracks = Array.from({ length: 10 }, (_, i) => ({ id: `t${i + 1}` }));
      expect(getRoundPreviewTracks(tenTracks, false)).toEqual({
        visible: tenTracks.slice(0, 3),
        hiddenCount: 7,
        isTruncated: true,
      });
      expect(getRoundPreviewTracks(tenTracks, true)).toEqual({
        visible: tenTracks,
        hiddenCount: 0,
        isTruncated: false,
      });
    });

    it('computes dynamic face ruler axis, ticks, stacking, and mean positioning', () => {
      // Empty input
      const empty = computeFaceRulerLayout([], null);
      expect(empty.points).toEqual([]);
      expect(empty.axisMin).toBe(0);
      expect(empty.axisMax).toBe(10);
      expect(empty.meanPercent).toBeNull();

      // Single score (8.5) pads symmetrically to [7, 10]
      const single = computeFaceRulerLayout(
        [
          {
            id: 'r1',
            userId: 'u1',
            username: 'nina',
            displayName: 'Nina',
            avatarUrl: null,
            avatarColor: '#B9A6FF',
            score: 8.5,
            isViewer: true,
          },
        ],
        null,
      );
      expect(single.axisMin).toBe(7);
      expect(single.axisMax).toBe(10);
      expect(single.ticks).toEqual([7, 8, 9, 10]);
      expect(single.points[0]!.xPercent).toBeCloseTo(50, 5);
      expect(single.points[0]!.stackIndex).toBe(0);

      // Single extreme score (10) pads to [8, 10]
      const singleTen = computeFaceRulerLayout(
        [
          {
            id: 'r1',
            userId: 'u1',
            username: 'nina',
            displayName: 'Nina',
            avatarUrl: null,
            avatarColor: '#B9A6FF',
            score: 10,
            isViewer: true,
          },
        ],
        null,
      );
      expect(singleTen.axisMin).toBe(8);
      expect(singleTen.axisMax).toBe(10);
      expect(singleTen.points[0]!.xPercent).toBe(100);

      // In Rainbows example: scores 5.0..9.5 -> axis 5..10 with 1-point ticks and viewer at stackIndex 0
      const inRainbows = computeFaceRulerLayout(
        [
          {
            id: 'r1',
            userId: 'u1',
            username: 'bia',
            displayName: 'Bia',
            avatarUrl: null,
            avatarColor: '#7EE0B8',
            score: 5.0,
            isViewer: false,
          },
          {
            id: 'r2',
            userId: 'u2',
            username: 'rafa',
            displayName: 'Rafa',
            avatarUrl: null,
            avatarColor: '#7FB8FF',
            score: 9.5,
            isViewer: false,
          },
          {
            id: 'r3',
            userId: 'u3',
            username: 'nina',
            displayName: 'Nina',
            avatarUrl: null,
            avatarColor: '#F4A6C6',
            score: 9.5,
            isViewer: true,
          },
        ],
        8.0,
        2.1,
      );
      expect(inRainbows.axisMin).toBe(5);
      expect(inRainbows.axisMax).toBe(10);
      expect(inRainbows.ticks).toEqual([5, 6, 7, 8, 9, 10]);
      expect(inRainbows.meanPercent).toBeCloseTo(60, 5);
      expect(inRainbows.maxStack).toBe(2);
      const ninaPoint = inRainbows.points.find((p) => p.userId === 'u3')!;
      const rafaPoint = inRainbows.points.find((p) => p.userId === 'u2')!;
      expect(ninaPoint.xPercent).toBeCloseTo(90, 5);
      expect(ninaPoint.stackIndex).toBe(0);
      expect(rafaPoint.stackIndex).toBe(1);

      // Wide spread (3.5..9.5) nudges odd span 7 to even span 8 -> axis 2..10, ticks [2, 4, 6, 8, 10]
      const brat = computeFaceRulerLayout(
        [
          {
            id: 'r1',
            userId: 'u1',
            username: 'leo',
            displayName: 'Léo',
            avatarUrl: null,
            avatarColor: '#B9A6FF',
            score: 3.5,
            isViewer: false,
          },
          {
            id: 'r2',
            userId: 'u2',
            username: 'bia',
            displayName: 'Bia',
            avatarUrl: null,
            avatarColor: '#7EE0B8',
            score: 9.5,
            isViewer: false,
          },
        ],
        6.5,
      );
      expect(brat.axisMin).toBe(2);
      expect(brat.axisMax).toBe(10);
      expect(brat.ticks).toEqual([2, 4, 6, 8, 10]);
    });

    it('summarizes per-track averages strictly from current group members', () => {
      const averages = summarizeGroupTrackAverages(
        [
          { userId: 'u1', trackId: 't1', score: 9.0 },
          { userId: 'u2', trackId: 't1', score: 8.0 },
          { userId: 'outsider', trackId: 't1', score: 1.0 },
          { userId: 'u1', trackId: 't2', score: 7.5 },
        ],
        ['u1', 'u2'],
      );
      expect(averages).toEqual({
        t1: { averageScore: 8.5, ratingCount: 2 },
        t2: { averageScore: 7.5, ratingCount: 1 },
      });
    });
  });

  describe('resolveNextRoundNotice', () => {
    it('returns null when the round is not closed or rounds are disabled', () => {
      expect(
        resolveNextRoundNotice({
          state: 'open',
          viewerId: 'u1',
          roundsEnabled: true,
          nextRound: { number: 2, state: 'awaiting_pick', pickerId: 'u1', pickerName: 'Nina' },
          predictedPicker: { userId: 'u1', displayName: 'Nina' },
        }),
      ).toBeNull();

      expect(
        resolveNextRoundNotice({
          state: 'awaiting_pick',
          viewerId: 'u1',
          roundsEnabled: true,
          nextRound: null,
          predictedPicker: { userId: 'u1', displayName: 'Nina' },
        }),
      ).toBeNull();

      expect(
        resolveNextRoundNotice({
          state: 'closed',
          viewerId: 'u1',
          roundsEnabled: false,
          nextRound: { number: 2, state: 'awaiting_pick', pickerId: 'u1', pickerName: 'Nina' },
          predictedPicker: { userId: 'u1', displayName: 'Nina' },
        }),
      ).toBeNull();

      expect(
        resolveNextRoundNotice({
          state: 'closed',
          viewerId: 'u1',
          roundsEnabled: true,
          nextRound: null,
          predictedPicker: null,
        }),
      ).toBeNull();
    });

    it('returns your_turn when next round is awaiting_pick by the viewer', () => {
      expect(
        resolveNextRoundNotice({
          state: 'closed',
          viewerId: 'u1',
          roundsEnabled: true,
          nextRound: { number: 6, state: 'awaiting_pick', pickerId: 'u1', pickerName: 'Nina' },
          predictedPicker: { userId: 'u2', displayName: 'Rafa' },
        }),
      ).toEqual({ kind: 'your_turn', roundNumber: 6 });
    });

    it('returns other_turn when next round is awaiting_pick by another member', () => {
      expect(
        resolveNextRoundNotice({
          state: 'closed',
          viewerId: 'u1',
          roundsEnabled: true,
          nextRound: { number: 6, state: 'awaiting_pick', pickerId: 'u2', pickerName: 'Rafa' },
          predictedPicker: { userId: 'u1', displayName: 'Nina' },
        }),
      ).toEqual({ kind: 'other_turn', roundNumber: 6, pickerName: 'Rafa' });
    });

    it('returns waiting_pick when next round exists awaiting pick without a known picker', () => {
      expect(
        resolveNextRoundNotice({
          state: 'closed',
          viewerId: 'u1',
          roundsEnabled: true,
          nextRound: { number: 6, state: 'awaiting_pick', pickerId: null, pickerName: null },
          predictedPicker: { userId: 'u2', displayName: 'Rafa' },
        }),
      ).toEqual({ kind: 'waiting_pick', roundNumber: 6 });

      expect(
        resolveNextRoundNotice({
          state: 'closed',
          viewerId: 'u1',
          roundsEnabled: true,
          nextRound: { number: 6, state: 'awaiting_pick', pickerId: 'u2', pickerName: '  ' },
          predictedPicker: null,
        }),
      ).toEqual({ kind: 'waiting_pick', roundNumber: 6 });
    });

    it('returns started when next round already has an album (open or closed)', () => {
      expect(
        resolveNextRoundNotice({
          state: 'closed',
          viewerId: 'u1',
          roundsEnabled: true,
          nextRound: { number: 4, state: 'open', pickerId: 'u2', pickerName: 'Rafa' },
          predictedPicker: { userId: 'u1', displayName: 'Nina' },
        }),
      ).toEqual({ kind: 'started', roundNumber: 4 });

      expect(
        resolveNextRoundNotice({
          state: 'closed',
          viewerId: 'u1',
          roundsEnabled: true,
          nextRound: { number: 2, state: 'closed', pickerId: 'u2', pickerName: 'Rafa' },
          predictedPicker: { userId: 'u1', displayName: 'Nina' },
        }),
      ).toEqual({ kind: 'started', roundNumber: 2 });
    });

    it('shows nothing when the next round could not be loaded', () => {
      expect(
        resolveNextRoundNotice({
          state: 'closed',
          viewerId: 'u1',
          roundsEnabled: true,
          nextRound: 'unknown',
          predictedPicker: { userId: 'u2', displayName: 'Rafa' },
        }),
      ).toBeNull();
    });

    it('returns predicted only when next round does not exist yet', () => {
      expect(
        resolveNextRoundNotice({
          state: 'closed',
          viewerId: 'u1',
          roundsEnabled: true,
          nextRound: null,
          predictedPicker: { userId: 'u1', displayName: 'Nina' },
        }),
      ).toEqual({ kind: 'predicted', pickerName: 'Nina', isViewer: true });

      expect(
        resolveNextRoundNotice({
          state: 'closed',
          viewerId: 'u1',
          roundsEnabled: true,
          nextRound: null,
          predictedPicker: { userId: 'u2', displayName: 'Rafa' },
        }),
      ).toEqual({ kind: 'predicted', pickerName: 'Rafa', isViewer: false });
    });
  });
});
