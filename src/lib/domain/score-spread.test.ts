import { describe, expect, it } from 'vitest';
import {
  classifyScoreSpread,
  isRoundControversial,
  MIN_RATINGS_FOR_SPREAD,
  MIXED_STDDEV_THRESHOLD,
  POLEMICA_MIN_RATINGS,
  POLEMICA_STDDEV_THRESHOLD,
} from './score-spread';

describe('score-spread domain helpers', () => {
  it('exports the canonical spread thresholds and minimums', () => {
    expect(POLEMICA_MIN_RATINGS).toBe(3);
    expect(POLEMICA_STDDEV_THRESHOLD).toBe(1.8);
    expect(MIXED_STDDEV_THRESHOLD).toBe(1.0);
    expect(MIN_RATINGS_FOR_SPREAD).toBe(2);
  });

  describe('classifyScoreSpread', () => {
    it('returns null below two ratings or for invalid values', () => {
      expect(classifyScoreSpread(0.5, 1)).toBeNull();
      expect(classifyScoreSpread(null, 4)).toBeNull();
      expect(classifyScoreSpread(-0.1, 4)).toBeNull();
      expect(classifyScoreSpread(Number.NaN, 4)).toBeNull();
      expect(classifyScoreSpread(Number.POSITIVE_INFINITY, 4)).toBeNull();
    });

    it('classifies by the 1.0 and 1.8 thresholds', () => {
      expect(classifyScoreSpread(0, 2)).toBe('similar');
      expect(classifyScoreSpread(0.99, 3)).toBe('similar');
      expect(classifyScoreSpread(1.0, 3)).toBe('mixed');
      expect(classifyScoreSpread(1.79, 3)).toBe('mixed');
      expect(classifyScoreSpread(1.8, 3)).toBe('divided');
      expect(classifyScoreSpread(2.5, 3)).toBe('divided');
    });

    it('treats floating point values just under 1.8 as divided', () => {
      expect(classifyScoreSpread(1.7999999999999998, 2)).toBe('divided');
    });

    it('keeps the float tolerance tight and rejects non-finite counts', () => {
      expect(classifyScoreSpread(1.8 - 1e-8, 3)).toBe('mixed');
      expect(classifyScoreSpread(1.0 - 1e-12, 2)).toBe('similar');
      expect(classifyScoreSpread(1.8, 1)).toBeNull();
      expect(classifyScoreSpread(1, Number.NaN)).toBeNull();
      expect(classifyScoreSpread(1, Number.POSITIVE_INFINITY)).toBeNull();
    });
  });

  describe('isRoundControversial', () => {
    it('needs three ratings and a divided spread', () => {
      expect(isRoundControversial(2, 3.0)).toBe(false);
      expect(isRoundControversial(4, 1.2)).toBe(false);
      expect(isRoundControversial(4, null)).toBe(false);
      expect(isRoundControversial(4, 2.1)).toBe(true);
      expect(isRoundControversial(3, 1.7999999999999998)).toBe(true);
      expect(isRoundControversial(3, 1.8)).toBe(true);
      expect(isRoundControversial(Number.NaN, 2.1)).toBe(false);
    });
  });
});
