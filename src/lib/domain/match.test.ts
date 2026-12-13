import { describe, expect, it } from 'vitest';
import {
  computeDotPlotLayout,
  decodeFeedCursor,
  encodeFeedCursor,
  formatCommonAlbumsCount,
  formatConfidenceLabel,
  formatDecimalPtBr,
  formatMatchAriaLabel,
  formatMatchPercent,
  formatMeanAbsDiffPtBr,
  formatStdDevPtBr,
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

  it('formats pt-BR mean absolute difference with decimal comma and singular/plural ponto', () => {
    expect(formatMeanAbsDiffPtBr(null)).toBeNull();
    expect(formatMeanAbsDiffPtBr(-1)).toBeNull();
    expect(formatMeanAbsDiffPtBr(0)).toBe('diferença média de 0,0 ponto');
    expect(formatMeanAbsDiffPtBr(0.8)).toBe('diferença média de 0,8 ponto');
    expect(formatMeanAbsDiffPtBr(1.0)).toBe('diferença média de 1,0 ponto');
    expect(formatMeanAbsDiffPtBr(1.94)).toBe('diferença média de 1,9 ponto');
    expect(formatMeanAbsDiffPtBr(1.96)).toBe('diferença média de 2,0 pontos');
    expect(formatMeanAbsDiffPtBr(2.45)).toBe('diferença média de 2,5 pontos');
  });

  it('formats standard deviation and decimals in pt-BR', () => {
    expect(formatDecimalPtBr(1.24)).toBe('1,2');
    expect(formatDecimalPtBr(0)).toBe('0,0');
    expect(formatStdDevPtBr(null)).toBeNull();
    expect(formatStdDevPtBr(1.23)).toBe('as notas variam ±1,2');
    expect(formatStdDevPtBr(0)).toBe('as notas variam ±0,0');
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

    expect(layout.summaryText).toContain('Média do grupo 7,7');
    expect(layout.summaryText).toContain('as notas variam ±2,6');
    expect(layout.summaryText).toContain('Nina (você): 9,5');
    expect(layout.summaryText).toContain('Léo: 4,0');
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
});
