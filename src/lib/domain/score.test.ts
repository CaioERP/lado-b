import { describe, expect, it } from 'vitest';
import { formatScore, isValidScore } from './score';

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

describe('formatScore', () => {
  it('formats 10 without decimals and other scores with one decimal', () => {
    expect(formatScore(10)).toBe('10');
    expect(formatScore(9)).toBe('9.0');
    expect(formatScore(7.5)).toBe('7.5');
    expect(formatScore(0.5)).toBe('0.5');
    expect(formatScore(0)).toBe('0.0');
    expect(formatScore(-0)).toBe('0.0');
  });

  it('throws on non-finite values', () => {
    expect(() => formatScore(Number.NaN)).toThrow(RangeError);
    expect(() => formatScore(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
