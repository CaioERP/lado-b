import { describe, expect, it } from 'vitest';
import {
  buildScoreDistribution,
  clampAndSnapScore,
  formatAverageScore,
  formatDecimal,
  formatScore,
  formatScoreAriaLabel,
  integerScoreForKey,
  isValidScore,
  parseScoreInput,
  SCORE_STEPS,
  scorePickerState,
  stepScore,
} from './score';

describe('isValidScore', () => {
  it('accepts boundary and half-step scores from 0 to 10', () => {
    expect(isValidScore(0)).toBe(true);
    expect(isValidScore(-0)).toBe(true);
    expect(isValidScore(0.5)).toBe(true);
    expect(isValidScore(7.5)).toBe(true);
    expect(isValidScore(9)).toBe(true);
    expect(isValidScore(9.5)).toBe(true);
    expect(isValidScore(10)).toBe(true);
  });

  it('rejects out-of-range, non-half-step, and non-finite numbers', () => {
    expect(isValidScore(-0.5)).toBe(false);
    expect(isValidScore(9.75)).toBe(false);
    expect(isValidScore(10.5)).toBe(false);
    expect(isValidScore(0.1)).toBe(false);
    expect(isValidScore(Number.NaN)).toBe(false);
    expect(isValidScore(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isValidScore(Number.NEGATIVE_INFINITY)).toBe(false);
  });
});

describe('score step and parsing helpers', () => {
  it('defines 21 half-point steps from 0 to 10', () => {
    expect(SCORE_STEPS).toHaveLength(21);
    expect(SCORE_STEPS[0]).toBe(0);
    expect(SCORE_STEPS[20]).toBe(10);
  });

  it('clamps and snaps arbitrary numbers to 0.5 steps within [0, 10]', () => {
    expect(clampAndSnapScore(-3)).toBe(0);
    expect(clampAndSnapScore(12)).toBe(10);
    expect(clampAndSnapScore(7.3)).toBe(7.5);
    expect(clampAndSnapScore(7.2)).toBe(7);
    expect(clampAndSnapScore(Number.NaN)).toBe(0);
  });

  it('steps scores up and down in 0.5 increments without exceeding bounds', () => {
    expect(stepScore(8, 1)).toBe(8.5);
    expect(stepScore(8, -1)).toBe(7.5);
    expect(stepScore(10, 1)).toBe(10);
    expect(stepScore(0, -1)).toBe(0);
    expect(stepScore(6.5, 3)).toBe(8);
  });

  it('parses decimal dot and comma inputs and rejects invalid values', () => {
    expect(parseScoreInput('8.5')).toBe(8.5);
    expect(parseScoreInput('8,5')).toBe(8.5);
    expect(parseScoreInput('10')).toBe(10);
    expect(parseScoreInput('0')).toBe(0);
    expect(parseScoreInput(7.5)).toBe(7.5);
    expect(parseScoreInput('7.3')).toBeNull();
    expect(parseScoreInput('10.5')).toBeNull();
    expect(parseScoreInput('-1')).toBeNull();
    expect(parseScoreInput('')).toBeNull();
    expect(parseScoreInput('abc')).toBeNull();
  });
});

describe('formatDecimal', () => {
  it('formats non-negative decimals with one decimal place using a point', () => {
    expect(formatDecimal(0)).toBe('0.0');
    expect(formatDecimal(-0)).toBe('0.0');
    expect(formatDecimal(0.8)).toBe('0.8');
    expect(formatDecimal(1.24)).toBe('1.2');
    expect(formatDecimal(1.25)).toBe('1.3');
    expect(formatDecimal(-2.34)).toBe('2.3');
    expect(formatDecimal(Number.NaN)).toBe('0.0');
    expect(formatDecimal(Number.POSITIVE_INFINITY)).toBe('0.0');
  });
});

describe('formatScore & formatAverageScore', () => {
  it('formats 10 without decimals and other scores with one decimal', () => {
    expect(formatScore(10)).toBe('10');
    expect(formatScore(9)).toBe('9.0');
    expect(formatScore(7.5)).toBe('7.5');
    expect(formatScore(0.5)).toBe('0.5');
    expect(formatScore(0)).toBe('0.0');
    expect(formatScore(-0)).toBe('0.0');
  });

  it('formats averages or returns empty symbol for null', () => {
    expect(formatAverageScore(null)).toBe('–');
    expect(formatAverageScore(8.44)).toBe('8.4');
    expect(formatAverageScore(8.46)).toBe('8.5');
    expect(formatAverageScore(10)).toBe('10');
  });

  it('throws on non-finite values', () => {
    expect(() => formatScore(Number.NaN)).toThrow(RangeError);
    expect(() => formatScore(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('formatScoreAriaLabel', () => {
  it('returns "Sem nota" for null', () => {
    expect(formatScoreAriaLabel(null)).toBe('Sem nota');
  });

  it('uses decimal point for numeric scores', () => {
    expect(formatScoreAriaLabel(9.5)).toBe('Nota 9.5 de 10');
    expect(formatScoreAriaLabel(9)).toBe('Nota 9.0 de 10');
    expect(formatScoreAriaLabel(10)).toBe('Nota 10 de 10');
    expect(formatScoreAriaLabel(0)).toBe('Nota 0.0 de 10');
    expect(formatScoreAriaLabel(-0)).toBe('Nota 0.0 de 10');
  });

  it('formats English score aria labels with decimal point', () => {
    expect(formatScoreAriaLabel(null, 'en')).toBe('No score');
    expect(formatScoreAriaLabel(9.5, 'en')).toBe('Score 9.5 out of 10');
    expect(formatScoreAriaLabel(10, 'en')).toBe('Score 10 out of 10');
  });

  it('throws on non-finite values', () => {
    expect(() => formatScoreAriaLabel(Number.NaN)).toThrow(RangeError);
  });
});

describe('buildScoreDistribution', () => {
  it('buckets 0.5-step scores into 11 integer buckets (0..10) with normalized heights and pt-BR summary', () => {
    const result = buildScoreDistribution([
      { score: 9.0, count: 1 },
      { score: 9.5, count: 3 },
      { score: 10.0, count: 2 },
      { score: 0.5, count: 1 },
      { score: 7.3, count: 5 }, // invalid score ignored
    ]);

    expect(result.totalCount).toBe(7);
    expect(result.maxBucketCount).toBe(4);
    expect(result.buckets).toHaveLength(11);

    expect(result.buckets[0]).toMatchObject({
      bucket: 0,
      label: '0',
      rangeLabel: '0 a 0.5',
      count: 1,
      heightPercent: 25,
    });
    expect(result.buckets[9]).toMatchObject({
      bucket: 9,
      label: '9',
      rangeLabel: '9 a 9.5',
      count: 4,
      heightPercent: 100,
    });
    expect(result.buckets[10]).toMatchObject({
      bucket: 10,
      label: '10',
      rangeLabel: '10',
      count: 2,
      heightPercent: 50,
    });

    expect(result.summaryText).toContain('7 avaliações');
    expect(result.summaryText).toContain('nota 9 a 9.5: 4 discos');
    expect(result.summaryText).toContain('nota 10: 2 discos');
  });

  it('handles empty distributions cleanly', () => {
    const empty = buildScoreDistribution([]);
    expect(empty.totalCount).toBe(0);
    expect(empty.maxBucketCount).toBe(0);
    expect(empty.buckets.every((b) => b.count === 0 && b.heightPercent === 0)).toBe(true);
    expect(empty.summaryText).toBe('Nenhuma avaliação registrada ainda.');

    const emptyEn = buildScoreDistribution([], 'en');
    expect(emptyEn.summaryText).toBe('No reviews recorded yet.');

    const enDist = buildScoreDistribution(
      [
        { score: 9.5, count: 2 },
        { score: 10, count: 1 },
      ],
      'en',
    );
    expect(enDist.buckets[9]?.rangeLabel).toBe('9 to 9.5');
    expect(enDist.summaryText).toBe(
      'Distribution of 3 reviews: score 9 to 9.5: 2 albums; score 10: 1 album.',
    );
  });

  it('builds English score distribution ranges and summary text', () => {
    const result = buildScoreDistribution(
      [
        { score: 9.5, count: 1 },
        { score: 10, count: 2 },
      ],
      'en',
    );
    expect(result.buckets[9]?.rangeLabel).toBe('9 to 9.5');
    expect(result.buckets[10]?.rangeLabel).toBe('10');
    expect(result.summaryText).toBe(
      'Distribution of 3 reviews: score 9 to 9.5: 1 album; score 10: 2 albums.',
    );

    expect(buildScoreDistribution([], 'en').summaryText).toBe('No reviews recorded yet.');
  });
});

describe('integerScoreForKey', () => {
  it('maps arrow, Home, and End keys to clamped integer scores and ignores others', () => {
    expect(integerScoreForKey('ArrowRight', 9)).toBe(10);
    expect(integerScoreForKey('ArrowRight', 10)).toBe(10);
    expect(integerScoreForKey('ArrowUp', 0)).toBe(1);
    expect(integerScoreForKey('ArrowLeft', 0)).toBe(0);
    expect(integerScoreForKey('ArrowDown', 5)).toBe(4);
    expect(integerScoreForKey('Home', 7)).toBe(0);
    expect(integerScoreForKey('End', 2)).toBe(10);
    expect(integerScoreForKey('Enter', 3)).toBeNull();
  });

  it('stays inside 0–10 at both ends', () => {
    expect(integerScoreForKey('ArrowLeft', 10)).toBe(9);
    expect(integerScoreForKey('ArrowDown', 0)).toBe(0);
    expect(integerScoreForKey('ArrowUp', 10)).toBe(10);
    expect(integerScoreForKey('Home', 0)).toBe(0);
    expect(integerScoreForKey('End', 10)).toBe(10);
  });
});

describe('scorePickerState', () => {
  it('derives active integer, half-step, tabbable cell, and step bounds', () => {
    expect(scorePickerState(null)).toEqual({
      activeInteger: null,
      hasHalfStep: false,
      tabbableInteger: 0,
      canDecrease: false,
      canIncrease: false,
    });

    expect(scorePickerState(9.5)).toEqual({
      activeInteger: 9,
      hasHalfStep: true,
      tabbableInteger: 9,
      canDecrease: true,
      canIncrease: true,
    });

    expect(scorePickerState(0)).toEqual({
      activeInteger: 0,
      hasHalfStep: false,
      tabbableInteger: 0,
      canDecrease: false,
      canIncrease: true,
    });

    expect(scorePickerState(10)).toEqual({
      activeInteger: 10,
      hasHalfStep: false,
      tabbableInteger: 10,
      canDecrease: true,
      canIncrease: false,
    });
  });

  it('marks the 0 cell with a half step for 0.5', () => {
    expect(scorePickerState(0.5)).toEqual({
      activeInteger: 0,
      hasHalfStep: true,
      tabbableInteger: 0,
      canDecrease: true,
      canIncrease: true,
    });
  });
});
