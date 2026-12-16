import { describe, expect, it } from 'vitest';
import {
  computeDotPlotLayout,
  decodeFeedCursor,
  encodeFeedCursor,
  formatCommonAlbumsCount,
  formatConfidenceLabel,
  formatMatchAriaLabel,
  formatMatchPercent,
  formatMeanAbsDiff,
  formatStdDev,
  groupHomeFeedItems,
  parseHomeFeedTab,
  parseMatchConfidence,
  scoreToAxisPercent,
  type DotPlotInputPoint,
} from './match';

describe('match domain helpers', () => {
  it('parses and formats confidence labels in pt-BR', () => {
    expect(parseMatchConfidence('preliminar')).toBe('preliminar');
    expect(parseMatchConfidence('confiavel')).toBe('confiavel');
    expect(parseMatchConfidence('solido')).toBe('solido');
    expect(parseMatchConfidence('unknown')).toBeNull();
    expect(parseMatchConfidence(null)).toBeNull();

    expect(formatConfidenceLabel('preliminar')).toBe('Preliminar');
    expect(formatConfidenceLabel('confiavel')).toBe('Confiável');
    expect(formatConfidenceLabel('solido')).toBe('Sólido');
  });

  it('formats common album counts with proper singular and plural', () => {
    expect(formatCommonAlbumsCount(0)).toBe('0 discos em comum');
    expect(formatCommonAlbumsCount(1)).toBe('1 disco em comum');
    expect(formatCommonAlbumsCount(8)).toBe('8 discos em comum');
  });

  it('formats match percentage and accessible aria labels', () => {
    expect(formatMatchPercent(null)).toBe('–');
    expect(formatMatchPercent(Number.NaN)).toBe('–');
    expect(formatMatchPercent(84.4)).toBe('84%');
    expect(formatMatchPercent(84.6)).toBe('85%');
    expect(formatMatchPercent(105)).toBe('100%');
    expect(formatMatchPercent(-5)).toBe('0%');

    expect(formatMatchAriaLabel(null)).toBe('Sem match ainda');
    expect(formatMatchAriaLabel(null, 'genre')).toBe('Sem afinidade de gênero ainda');
    expect(formatMatchAriaLabel(83.7)).toBe('Match de 84%');
    expect(formatMatchAriaLabel(77.2, 'genre')).toBe('Afinidade de gênero de 77%');
  });

  it('formats mean absolute difference with decimal point and singular/plural ponto', () => {
    expect(formatMeanAbsDiff(null)).toBeNull();
    expect(formatMeanAbsDiff(-1)).toBeNull();
    expect(formatMeanAbsDiff(0)).toBe('diferença média de 0.0 ponto');
    expect(formatMeanAbsDiff(0.8)).toBe('diferença média de 0.8 ponto');
    expect(formatMeanAbsDiff(1.0)).toBe('diferença média de 1.0 ponto');
    expect(formatMeanAbsDiff(1.94)).toBe('diferença média de 1.9 ponto');
    expect(formatMeanAbsDiff(1.96)).toBe('diferença média de 2.0 pontos');
    expect(formatMeanAbsDiff(2.45)).toBe('diferença média de 2.5 pontos');
  });

  it('formats standard deviation into human dispersion labels using the polêmica threshold', () => {
    expect(formatStdDev(null)).toBeNull();
    expect(formatStdDev(-0.5)).toBeNull();
    expect(formatStdDev(0)).toBe('notas parecidas');
    expect(formatStdDev(0.85)).toBe('notas parecidas');
    expect(formatStdDev(1.0)).toBe('notas variadas');
    expect(formatStdDev(1.6)).toBe('notas variadas');
    expect(formatStdDev(1.8)).toBe('grupo dividido');
    expect(formatStdDev(2.5)).toBe('grupo dividido');
  });

  it('maps scores to 0..100 axis percentages and stacks colliding dots cleanly', () => {
    expect(scoreToAxisPercent(0)).toBe(0);
    expect(scoreToAxisPercent(5)).toBe(50);
    expect(scoreToAxisPercent(9.5)).toBe(95);
    expect(scoreToAxisPercent(10)).toBe(100);
    expect(scoreToAxisPercent(12)).toBe(100);
    expect(scoreToAxisPercent(-2)).toBe(0);

    const inputs: DotPlotInputPoint[] = [
      {
        id: 'r1',
        userId: 'u-rafa',
        username: 'rafa',
        displayName: 'Rafa',
        avatarUrl: null,
        avatarColor: '#7FB8FF',
        score: 9.5,
        isViewer: false,
      },
      {
        id: 'r2',
        userId: 'u-nina',
        username: 'nina',
        displayName: 'Nina',
        avatarUrl: null,
        avatarColor: '#B9A6FF',
        score: 9.5,
        isViewer: true,
      },
      {
        id: 'r3',
        userId: 'u-leo',
        username: 'leo',
        displayName: 'Léo',
        avatarUrl: null,
        avatarColor: '#FFB86B',
        score: 4.0,
        isViewer: false,
      },
    ];

    const layout = computeDotPlotLayout(inputs, 7.67, 2.59);
    expect(layout.maxStack).toBe(2);
    expect(layout.meanPercent).toBeCloseTo(76.7, 1);

    const leo = layout.points.find((p) => p.username === 'leo');
    const nina = layout.points.find((p) => p.username === 'nina');
    const rafa = layout.points.find((p) => p.username === 'rafa');

    expect(leo?.xPercent).toBe(40);
    expect(leo?.stackIndex).toBe(0);
    expect(leo?.stackSize).toBe(1);

    // Viewer gets stackIndex 0 at colliding score 9.5
    expect(nina?.xPercent).toBe(95);
    expect(nina?.stackIndex).toBe(0);
    expect(nina?.stackSize).toBe(2);

    expect(rafa?.xPercent).toBe(95);
    expect(rafa?.stackIndex).toBe(1);
    expect(rafa?.stackSize).toBe(2);

    expect(layout.summaryText).toContain('Média do grupo 7.7');
    expect(layout.summaryText).toContain('grupo dividido');
    expect(layout.summaryText).toContain('Nina (você): 9.5');
    expect(layout.summaryText).toContain('Léo: 4.0');

    const enLayout = computeDotPlotLayout(inputs, 7.67, 2.59, 'en');
    expect(enLayout.summaryText).toContain('Group average 7.7');
    expect(enLayout.summaryText).toContain('divided group');
    expect(enLayout.summaryText).toContain('Nina (you): 9.5');
    expect(enLayout.summaryText).toContain('Léo: 4.0');
  });

  it('formats match labels and prose in English when locale is en', () => {
    expect(formatConfidenceLabel('preliminar', 'en')).toBe('Preliminary');
    expect(formatConfidenceLabel('confiavel', 'en')).toBe('Reliable');
    expect(formatConfidenceLabel('solido', 'en')).toBe('Solid');

    expect(formatCommonAlbumsCount(0, 'en')).toBe('0 albums in common');
    expect(formatCommonAlbumsCount(1, 'en')).toBe('1 album in common');
    expect(formatCommonAlbumsCount(5, 'en')).toBe('5 albums in common');

    expect(formatMatchAriaLabel(null, 'match', 'en')).toBe('No match yet');
    expect(formatMatchAriaLabel(null, 'genre', 'en')).toBe('No genre affinity yet');
    expect(formatMatchAriaLabel(83.7, 'match', 'en')).toBe('84% match');
    expect(formatMatchAriaLabel(77.2, 'genre', 'en')).toBe('77% genre affinity');

    expect(formatMeanAbsDiff(0.8, 'en')).toBe('avg. difference of 0.8 points');
    expect(formatMeanAbsDiff(1.0, 'en')).toBe('avg. difference of 1.0 point');
    expect(formatMeanAbsDiff(2.45, 'en')).toBe('avg. difference of 2.5 points');

    expect(formatStdDev(0.5, 'en')).toBe('similar scores');
    expect(formatStdDev(1.2, 'en')).toBe('mixed scores');
    expect(formatStdDev(2.0, 'en')).toBe('divided group');
  });

  it('parses home feed tabs and encodes/decodes cursors safely', () => {
    expect(parseHomeFeedTab(undefined)).toBe('tudo');
    expect(parseHomeFeedTab('grupos')).toBe('grupos');
    expect(parseHomeFeedTab('SEGUINDO')).toBe('seguindo');
    expect(parseHomeFeedTab('invalid')).toBe('tudo');

    const encoded = encodeFeedCursor({
      createdAt: '2026-12-13T10:30:00.000Z',
      id: '11111111-2222-3333-4444-555555555555',
    });
    expect(decodeFeedCursor(encoded)).toEqual({
      createdAt: '2026-12-13T10:30:00.000Z',
      id: '11111111-2222-3333-4444-555555555555',
    });

    expect(decodeFeedCursor('bad-cursor')).toBeNull();
    expect(decodeFeedCursor('not-a-date|11111111-2222-3333-4444-555555555555')).toBeNull();
    expect(decodeFeedCursor('2026-12-13T10:30:00.000Z|not-a-uuid')).toBeNull();
  });

  it('groups home feed items by album + group + São Paulo day while preserving order and singletons', () => {
    const items = [
      {
        reviewId: 'r1',
        score: 8.5,
        createdAt: '2026-12-13T18:00:00.000Z', // Dec 13 SP
        album: { id: 'alb-1' },
        group: { id: 'grp-1' },
      },
      {
        reviewId: 'r2',
        score: 10,
        createdAt: '2026-12-13T15:00:00.000Z', // Dec 13 SP (same album + group + day)
        album: { id: 'alb-1' },
        group: { id: 'grp-1' },
      },
      {
        reviewId: 'r3',
        score: 9.0,
        createdAt: '2026-12-13T14:00:00.000Z', // Dec 13 SP (different group)
        album: { id: 'alb-1' },
        group: { id: 'grp-2' },
      },
      {
        reviewId: 'r4',
        score: 7.5,
        createdAt: '2026-12-13T02:30:00.000Z', // Dec 12 23:30 SP (previous calendar day in SP!)
        album: { id: 'alb-1' },
        group: { id: 'grp-1' },
      },
      {
        reviewId: 'r5',
        score: 9.5,
        createdAt: '2026-12-12T20:00:00.000Z', // Dec 12 17:00 SP (groups with r4!)
        album: { id: 'alb-1' },
        group: { id: 'grp-1' },
      },
    ];

    const entries = groupHomeFeedItems(items);
    expect(entries).toHaveLength(3);

    expect(entries[0]?.kind).toBe('group');
    if (entries[0]?.kind === 'group') {
      expect(entries[0].dayKey).toBe('2026-12-13');
      expect(entries[0].items.map((i) => i.reviewId)).toEqual(['r1', 'r2']);
    }

    expect(entries[1]?.kind).toBe('single');
    if (entries[1]?.kind === 'single') {
      expect(entries[1].item.reviewId).toBe('r3');
    }

    expect(entries[2]?.kind).toBe('group');
    if (entries[2]?.kind === 'group') {
      expect(entries[2].dayKey).toBe('2026-12-12');
      expect(entries[2].items.map((i) => i.reviewId)).toEqual(['r4', 'r5']);
    }
  });

  it('groupHomeFeedItems leaves tracks items unmerged and in order alongside grouped reviews', () => {
    const items = [
      {
        kind: 'review' as const,
        reviewId: 'r1',
        score: 9.0,
        createdAt: '2026-12-15T18:00:00.000Z',
        album: { id: 'alb-1' },
        group: { id: 'grp-1' },
      },
      {
        kind: 'tracks' as const,
        id: 'trk-grp-1',
        createdAt: '2026-12-15T17:00:00.000Z',
        album: { id: 'alb-1' },
        group: { id: 'grp-1' },
        trackCount: 3,
        topTrack: { title: 'Tudo Que Você Podia Ser', score: 9.5 },
      },
      {
        kind: 'review' as const,
        reviewId: 'r2',
        score: 8.5,
        createdAt: '2026-12-15T16:00:00.000Z',
        album: { id: 'alb-1' },
        group: { id: 'grp-1' },
      },
      {
        kind: 'tracks' as const,
        id: 'trk-grp-2',
        createdAt: '2026-12-15T15:00:00.000Z',
        album: { id: 'alb-1' },
        group: { id: 'grp-1' },
        trackCount: 1,
        topTrack: { title: 'Cais', score: 9.0 },
      },
    ];

    const entries = groupHomeFeedItems(items);
    expect(entries).toHaveLength(3);

    expect(entries[0]?.kind).toBe('group');
    if (entries[0]?.kind === 'group') {
      expect(entries[0].items.map((i) => i.reviewId)).toEqual(['r1', 'r2']);
    }

    expect(entries[1]?.kind).toBe('tracks');
    if (entries[1]?.kind === 'tracks') {
      expect(entries[1].item.id).toBe('trk-grp-1');
    }

    expect(entries[2]?.kind).toBe('tracks');
    if (entries[2]?.kind === 'tracks') {
      expect(entries[2].item.id).toBe('trk-grp-2');
    }
  });
});
