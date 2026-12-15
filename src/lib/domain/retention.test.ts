import { describe, expect, it } from 'vitest';
import {
  AWARD_KEYS,
  buildCardDownloadFilename,
  buildSeasonSpec,
  CARD_HEIGHT,
  CARD_WIDTH,
  formatAwardMetric,
  formatRecommendationByline,
  formatRecommendationLines,
  formatRetroPeriodLabel,
  getAwardMeta,
  getCardTitleFontSize,
  getCurrentSeason,
  getRetroPeriodBounds,
  getReviewCardScoreFontSize,
  isValidAwardKey,
  listAvailableSeasons,
  parseRetroPeriod,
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
