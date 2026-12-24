import { describe, expect, it } from 'vitest';
import {
  AWARD_KEYS,
  buildCardDownloadFilename,
  buildRetroHref,
  buildSeasonSpec,
  CARD_HEIGHT,
  CARD_WIDTH,
  compareRetroWallItems,
  formatAwardMetric,
  formatRecommendationByline,
  formatRecommendationLines,
  formatRetroPeriodLabel,
  getAwardMeta,
  getCardTitleFontSize,
  getCurrentSeason,
  getRetroNeighbors,
  getRetroPeriodBounds,
  getRetroRpcRefTime,
  getReviewCardScoreFontSize,
  isValidAwardKey,
  listAvailableSeasons,
  parseRetroPeriod,
  parseRetroRef,
  parseRetroTodos,
  parseSeasonKey,
  truncateCardText,
} from '@/lib/domain/retention';

describe('retrospective period bounds (America/Sao_Paulo)', () => {
  it('parses valid period keys and defaults invalid ones to mes', () => {
    expect(parseRetroPeriod('semana')).toBe('semana');
    expect(parseRetroPeriod('mes')).toBe('mes');
    expect(parseRetroPeriod('ano')).toBe('ano');
    expect(parseRetroPeriod('tudo')).toBe('tudo');
    expect(parseRetroPeriod('SEMANA')).toBe('semana');
    expect(parseRetroPeriod(['ano'])).toBe('ano');
    expect(parseRetroPeriod('invalid')).toBe('mes');
    expect(parseRetroPeriod(undefined)).toBe('mes');
  });

  it('respects São Paulo UTC-3 midnight at month and year boundaries', () => {
    // 2026-12-01T02:30:00Z is 2026-11-30 23:30 in São Paulo (still November!)
    const stillNovember = new Date('2026-12-01T02:30:00Z');
    const novBounds = getRetroPeriodBounds('mes', stillNovember);
    expect(novBounds.start?.toISOString()).toBe('2026-11-01T03:00:00.000Z');
    expect(novBounds.end?.toISOString()).toBe('2026-12-01T03:00:00.000Z');
    expect(formatRetroPeriodLabel('mes', stillNovember)).toBe('Novembro de 2026');

    // 2026-12-01T03:00:00Z is 2026-12-01 00:00 in São Paulo (December!)
    const decemberStart = new Date('2026-12-01T03:00:00Z');
    const decBounds = getRetroPeriodBounds('mes', decemberStart);
    expect(decBounds.start?.toISOString()).toBe('2026-12-01T03:00:00.000Z');
    expect(decBounds.end?.toISOString()).toBe('2027-01-01T03:00:00.000Z');
    expect(formatRetroPeriodLabel('mes', decemberStart)).toBe('Dezembro de 2026');

    // 2027-01-01T02:59:59Z is 2026-12-31 23:59:59 in São Paulo (still 2026!)
    const still2026 = new Date('2027-01-01T02:59:59Z');
    const year2026Bounds = getRetroPeriodBounds('ano', still2026);
    expect(year2026Bounds.start?.toISOString()).toBe('2026-01-01T03:00:00.000Z');
    expect(year2026Bounds.end?.toISOString()).toBe('2027-01-01T03:00:00.000Z');
    expect(formatRetroPeriodLabel('ano', still2026)).toBe('2026');
  });

  it('computes 7-calendar-day semana bounds and unbounded tudo bounds', () => {
    // 2026-12-13 12:00 SP = 2026-12-13T15:00:00Z
    const ref = new Date('2026-12-13T15:00:00Z');
    const week = getRetroPeriodBounds('semana', ref);
    expect(week.start?.toISOString()).toBe('2026-12-07T03:00:00.000Z');
    expect(week.end?.toISOString()).toBe('2026-12-14T03:00:00.000Z');
    expect(formatRetroPeriodLabel('semana', ref)).toBe('Últimos 7 dias');

    const all = getRetroPeriodBounds('tudo', ref);
    expect(all.start).toBeNull();
    expect(all.end).toBeNull();
    expect(formatRetroPeriodLabel('tudo', ref)).toBe('Até agora');
  });

  it('formats retrospective period labels and recommendation lines in English', () => {
    const ref = new Date('2026-12-13T15:00:00Z');
    expect(formatRetroPeriodLabel('semana', ref, 'en')).toBe('Last 7 days');
    expect(formatRetroPeriodLabel('mes', ref, 'en')).toBe('December 2026');
    expect(formatRetroPeriodLabel('ano', ref, 'en')).toBe('2026');
    expect(formatRetroPeriodLabel('tudo', ref, 'en')).toBe('All time');

    expect(formatRecommendationByline('Nina', 91.4, 9.5, 'en')).toBe('Nina · 91% match · gave 9.5');
    expect(formatRecommendationLines('Nina', 91.4, 9.5, 'en')).toEqual({
      whoLine: 'Nina (91% match)',
      scoreLine: 'Gave 9.5',
    });
  });

  it('parses ?em= references at noon SP, respects 23h SP / UTC day rollover, and rejects invalid/future/pre-2020/wrong-format/repeated values', () => {
    // 2026-12-01T02:30:00Z is 2026-11-30 23:30 in São Paulo (still November!)
    const nov2330Sp = new Date('2026-12-01T02:30:00Z');
    const curMonth = parseRetroRef('mes', undefined, nov2330Sp);
    expect(curMonth).toEqual({
      refDate: new Date('2026-11-30T15:00:00.000Z'),
      key: '2026-11',
      isCurrent: true,
    });
    // 2026-12 is already tomorrow's month in UTC, but STILL FUTURE in SP -> falls back to 2026-11!
    expect(parseRetroRef('mes', '2026-12', nov2330Sp)).toEqual(curMonth);
    expect(parseRetroRef('mes', '2026-11', nov2330Sp).isCurrent).toBe(true);

    // 2027-01-01T02:59:59Z is 2026-12-31 23:59:59 in SP (still 2026!)
    const dec31LateSp = new Date('2027-01-01T02:59:59Z');
    const curYear = parseRetroRef('ano', undefined, dec31LateSp);
    expect(curYear.key).toBe('2026');
    expect(curYear.isCurrent).toBe(true);
    expect(parseRetroRef('ano', '2027', dec31LateSp).key).toBe('2026');
    expect(parseRetroRef('ano', '2025', dec31LateSp)).toEqual({
      refDate: new Date('2025-06-15T15:00:00.000Z'),
      key: '2025',
      isCurrent: false,
    });

    // Wrong format, invalid, pre-2020, repeated URL params, and leap-year validation
    const now = new Date('2026-12-23T15:00:00Z');
    expect(parseRetroRef('ano', '2025-11', now).isCurrent).toBe(true);
    expect(parseRetroRef('ano', '2019', now).isCurrent).toBe(true);
    expect(parseRetroRef('ano', ['2024', '2022'], now)).toEqual({
      refDate: new Date('2024-06-15T15:00:00.000Z'),
      key: '2024',
      isCurrent: false,
    });

    expect(parseRetroRef('mes', '2026-13', now).isCurrent).toBe(true);
    expect(parseRetroRef('mes', '2026-00', now).isCurrent).toBe(true);
    expect(parseRetroRef('mes', '2026-11-01', now).isCurrent).toBe(true);
    expect(parseRetroRef('mes', '2019-12', now).isCurrent).toBe(true);
    expect(parseRetroRef('mes', ['2026-10', '2026-09'], now).key).toBe('2026-10');

    expect(parseRetroRef('semana', '2026-02-29', now).isCurrent).toBe(true); // 2026 not leap year
    expect(parseRetroRef('semana', '2024-02-29', now)).toEqual({
      refDate: new Date('2024-02-29T15:00:00.000Z'),
      key: '2024-02-29',
      isCurrent: false,
    });
    expect(parseRetroRef('semana', '2026-12-24', now).isCurrent).toBe(true); // future
    expect(parseRetroRef('semana', '2019-12-31', now).isCurrent).toBe(true); // pre-2020
    expect(parseRetroRef('semana', ['2026-12-16', '2026-12-09'], now).key).toBe('2026-12-16');

    expect(parseRetroRef('tudo', '2025', now)).toEqual({
      refDate: new Date('2026-12-23T15:00:00.000Z'),
      key: null,
      isCurrent: true,
    });

    expect(parseRetroTodos('1')).toBe(true);
    expect(parseRetroTodos(['1', '0'])).toBe(true);
    expect(parseRetroTodos('0')).toBe(false);
    expect(parseRetroTodos(undefined)).toBe(false);
  });

  it('computes previous/next neighbors with 2020 and current-period limits and builds hrefs', () => {
    const now = new Date('2026-12-23T15:00:00Z');

    // Tudo has no arrows
    expect(getRetroNeighbors('tudo', now, now)).toEqual({
      prev: null,
      next: null,
      nextIsCurrent: false,
    });

    // Ano
    expect(getRetroNeighbors('ano', new Date('2026-06-15T15:00:00Z'), now)).toEqual({
      prev: '2025',
      next: null,
      nextIsCurrent: false,
    });
    expect(getRetroNeighbors('ano', new Date('2025-06-15T15:00:00Z'), now)).toEqual({
      prev: '2024',
      next: '2026',
      nextIsCurrent: true,
    });
    expect(getRetroNeighbors('ano', new Date('2020-06-15T15:00:00Z'), now)).toEqual({
      prev: null,
      next: '2021',
      nextIsCurrent: false,
    });

    // Mes across year boundary and 2020 floor
    expect(getRetroNeighbors('mes', new Date('2026-01-15T15:00:00Z'), now)).toEqual({
      prev: '2025-12',
      next: '2026-02',
      nextIsCurrent: false,
    });
    expect(getRetroNeighbors('mes', new Date('2026-11-15T15:00:00Z'), now)).toEqual({
      prev: '2026-10',
      next: '2026-12',
      nextIsCurrent: true,
    });
    expect(getRetroNeighbors('mes', new Date('2020-01-15T15:00:00Z'), now)).toEqual({
      prev: null,
      next: '2020-02',
      nextIsCurrent: false,
    });

    // Semana 7-day steps, leap year, clamping to today, and 2020 floor
    expect(getRetroNeighbors('semana', new Date('2026-12-23T15:00:00Z'), now)).toEqual({
      prev: '2026-12-16',
      next: null,
      nextIsCurrent: false,
    });
    expect(getRetroNeighbors('semana', new Date('2026-12-16T15:00:00Z'), now)).toEqual({
      prev: '2026-12-09',
      next: '2026-12-23',
      nextIsCurrent: true,
    });
    expect(getRetroNeighbors('semana', new Date('2026-12-18T15:00:00Z'), now)).toEqual({
      prev: '2026-12-11',
      next: '2026-12-23',
      nextIsCurrent: true,
    });
    expect(getRetroNeighbors('semana', new Date('2024-03-04T15:00:00Z'), now)).toEqual({
      prev: '2024-02-26',
      next: '2024-03-11',
      nextIsCurrent: false,
    });
    expect(getRetroNeighbors('semana', new Date('2020-01-05T15:00:00Z'), now)).toEqual({
      prev: null,
      next: '2020-01-12',
      nextIsCurrent: false,
    });

    // buildRetroHref omits em when null or tudo
    expect(buildRetroHref('/retrospectiva', { period: 'ano' })).toBe('/retrospectiva?periodo=ano');
    expect(buildRetroHref('/retrospectiva', { period: 'ano', em: null })).toBe(
      '/retrospectiva?periodo=ano',
    );
    expect(buildRetroHref('/retrospectiva', { period: 'ano', em: '2025' })).toBe(
      '/retrospectiva?periodo=ano&em=2025',
    );
    expect(buildRetroHref('/retrospectiva', { period: 'ano', em: '2025', todos: true })).toBe(
      '/retrospectiva?periodo=ano&em=2025&todos=1',
    );
    expect(buildRetroHref('/retrospectiva', { period: 'tudo', em: '2025' })).toBe(
      '/retrospectiva?periodo=tudo',
    );
  });

  it('formats past week date ranges in pt-BR and en (same month, cross-month, cross-year)', () => {
    const now = new Date('2026-12-23T15:00:00Z');

    // Same month: Dec 10-16, 2026
    const dec16 = new Date('2026-12-16T15:00:00Z');
    expect(formatRetroPeriodLabel('semana', dec16, 'pt-BR', { isCurrent: false, now })).toBe(
      '10 a 16 de dezembro',
    );
    expect(formatRetroPeriodLabel('semana', dec16, 'en', { isCurrent: false, now })).toBe(
      'Dec 10–16',
    );

    // Cross month: Nov 28 - Dec 4, 2026
    const dec4 = new Date('2026-12-04T15:00:00Z');
    expect(formatRetroPeriodLabel('semana', dec4, 'pt-BR', { isCurrent: false, now })).toBe(
      '28 de nov. a 4 de dez.',
    );
    expect(formatRetroPeriodLabel('semana', dec4, 'en', { isCurrent: false, now })).toBe(
      'Nov 28 – Dec 4',
    );

    // Cross year: Dec 28, 2025 - Jan 3, 2026
    const jan3 = new Date('2026-01-03T15:00:00Z');
    expect(formatRetroPeriodLabel('semana', jan3, 'pt-BR', { isCurrent: false, now })).toBe(
      '28 de dez. de 2025 a 3 de jan. de 2026',
    );
    expect(formatRetroPeriodLabel('semana', jan3, 'en', { isCurrent: false, now })).toBe(
      'Dec 28, 2025 – Jan 3, 2026',
    );

    // Earlier year: Dec 10-16, 2025
    const dec16_2025 = new Date('2025-12-16T15:00:00Z');
    expect(formatRetroPeriodLabel('semana', dec16_2025, 'pt-BR', { isCurrent: false, now })).toBe(
      '10 a 16 de dezembro de 2025',
    );
    expect(formatRetroPeriodLabel('semana', dec16_2025, 'en', { isCurrent: false, now })).toBe(
      'Dec 10–16, 2025',
    );
  });

  it('computes RPC ref_time for past periods and sorts wall items matching SQL best_row', () => {
    expect(getRetroRpcRefTime('mes', new Date('2026-12-23T15:00:00Z'), true)).toBeUndefined();
    expect(getRetroRpcRefTime('tudo', new Date('2026-12-23T15:00:00Z'), false)).toBeUndefined();
    expect(getRetroRpcRefTime('ano', new Date('2025-06-15T15:00:00Z'), false)?.toISOString()).toBe(
      '2026-01-01T02:59:59.999Z',
    );
    expect(getRetroRpcRefTime('mes', new Date('2026-11-15T15:00:00Z'), false)?.toISOString()).toBe(
      '2026-12-01T02:59:59.999Z',
    );

    const sorted = [
      { albumId: 'b', title: 'Zebra', score: 9.5, createdAt: '2026-12-01T12:00:00Z' },
      { albumId: 'a', title: 'Alpha', score: 9.5, createdAt: '2026-12-01T12:00:00Z' },
      { albumId: 'c', title: 'Beta', score: 9.5, createdAt: '2026-12-02T12:00:00Z' },
      { albumId: 'd', title: 'Top', score: 10, createdAt: '2026-12-01T12:00:00Z' },
    ].sort(compareRetroWallItems);

    expect(sorted.map((x) => x.albumId)).toEqual(['d', 'c', 'a', 'b']);
  });
});

describe('seasons (calendar quarters in America/Sao_Paulo)', () => {
  it('maps dates to calendar quarters T1..T4 and formats labels', () => {
    const q4 = getCurrentSeason(new Date('2026-12-13T15:00:00Z'));
    expect(q4.key).toBe('2026-T4');
    expect(q4.label).toBe('Temporada T4 2026');
    expect(q4.shortLabel).toBe('T4 2026');
    expect(q4.startIso).toBe('2026-10-01T03:00:00.000Z');
    expect(q4.endIso).toBe('2027-01-01T03:00:00.000Z');

    // 2026-10-01T02:30:00Z is 2026-09-30 23:30 SP -> still T3!
    const stillQ3 = getCurrentSeason(new Date('2026-10-01T02:30:00Z'));
    expect(stillQ3.key).toBe('2026-T3');
    expect(stillQ3.label).toBe('Temporada T3 2026');

    const q1 = buildSeasonSpec(2026, 1);
    expect(q1.startIso).toBe('2026-01-01T03:00:00.000Z');
    expect(q1.endIso).toBe('2026-04-01T03:00:00.000Z');
  });

  it('parses valid season keys and falls back to current for future or invalid keys', () => {
    const ref = new Date('2026-12-13T15:00:00Z');
    expect(parseSeasonKey('2026-T2', ref).key).toBe('2026-T2');
    expect(parseSeasonKey('2025-T4', ref).key).toBe('2025-T4');
    expect(parseSeasonKey('2027-T1', ref).key).toBe('2026-T4');
    expect(parseSeasonKey('nope', ref).key).toBe('2026-T4');
  });

  it('lists available seasons in descending order', () => {
    const ref = new Date('2026-12-13T15:00:00Z');
    const list = listAvailableSeasons('2026-11-01T12:00:00Z', ref, 4);
    expect(list.map((s) => s.key)).toEqual(['2026-T4', '2026-T3', '2026-T2', '2026-T1']);
  });
});

describe('season awards labels, explanations, and metrics', () => {
  it('defines all 6 award keys with non-empty pt-BR titles and one-line explanations', () => {
    expect(AWARD_KEYS).toHaveLength(6);
    for (const key of AWARD_KEYS) {
      expect(isValidAwardKey(key)).toBe(true);
      const meta = getAwardMeta(key);
      expect(meta.title.length).toBeGreaterThan(2);
      expect(meta.explanation.length).toBeGreaterThan(10);
    }
    expect(isValidAwardKey('invalido')).toBe(false);
  });

  it('formats award metrics cleanly', () => {
    expect(formatAwardMetric('mao_aberta', 9.25, 6)).toBe('média 9.3 em 6 discos');
    expect(formatAwardMetric('ouvido_exigente', 6.4, 5)).toBe('média 6.4 em 5 discos');
    expect(formatAwardMetric('do_contra', 2.15, 4)).toBe('±2.2 pts da média em 4 discos');
    expect(formatAwardMetric('mais_pontual', 0.5, 3)).toBe('30 min após abrir (3 rodadas)');
    expect(formatAwardMetric('mais_pontual', 4, 4)).toBe('4h após abrir (4 rodadas)');
    expect(formatAwardMetric('mais_pontual', 60, 2)).toBe('2.5 dias após abrir (2 rodadas)');
    expect(formatAwardMetric('profeta', 9.5, 1)).toBe('média 9.5 em 1 rodada');
    expect(formatAwardMetric('maratonista', 7, 7)).toBe('7 discos avaliados');
  });
});

describe('recommendations and shareable card layout helpers', () => {
  it('formats recommendation bylines and two-line mobile reasons', () => {
    expect(formatRecommendationByline('Nina', 91.4, 9.5)).toBe('Nina · 91% de match · deu 9.5');
    expect(formatRecommendationByline('Theo', 78.6, 10)).toBe('Theo · 79% de match · deu 10');

    expect(formatRecommendationLines('Nina', 91.4, 9.5)).toEqual({
      whoLine: 'Nina (91% de match)',
      scoreLine: 'Deu 9.5',
    });
    expect(formatRecommendationLines('Theo', 78.6, 10)).toEqual({
      whoLine: 'Theo (79% de match)',
      scoreLine: 'Deu 10',
    });
  });

  it('provides 1080x1350 card dimensions and safe text/filename helpers', () => {
    expect(CARD_WIDTH).toBe(1080);
    expect(CARD_HEIGHT).toBe(1350);

    expect(truncateCardText('Clube Da Esquina', 30)).toBe('Clube Da Esquina');
    expect(truncateCardText('A very long album title that exceeds limit', 20)).toBe(
      'A very long album t…',
    );

    expect(getCardTitleFontSize('Blonde')).toBeGreaterThan(
      getCardTitleFontSize('Tropicália Ou Panis Et Circensis — Edição Especial de Luxo'),
    );
    expect(getReviewCardScoreFontSize('10')).toBeGreaterThan(getReviewCardScoreFontSize('9.5'));

    expect(buildCardDownloadFilename('review', 'Tropicália Ou Panis')).toBe(
      'lado-b-review-tropicalia-ou-panis.png',
    );
    expect(buildCardDownloadFilename('match', 'rafa')).toBe('lado-b-match-rafa.png');
    expect(buildCardDownloadFilename('retrospectiva', 'Domingo de Disco mes')).toBe(
      'lado-b-retrospectiva-domingo-de-disco-mes.png',
    );
  });
});
