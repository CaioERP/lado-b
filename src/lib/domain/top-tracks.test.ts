import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TOP_TRACKS_MODE,
  isTopTracksMode,
  resolveTopTracksMode,
  TOP_TRACKS_MODES,
  TOP_TRACKS_SIZE,
} from './top-tracks';

describe('top-tracks domain helpers', () => {
  it('defines Top 5 constants and validates modes', () => {
    expect(TOP_TRACKS_SIZE).toBe(5);
    expect(TOP_TRACKS_MODES).toEqual(['auto', 'manual']);
    expect(DEFAULT_TOP_TRACKS_MODE).toBe('auto');

    expect(isTopTracksMode('auto')).toBe(true);
    expect(isTopTracksMode('manual')).toBe(true);
    expect(isTopTracksMode('custom')).toBe(false);
    expect(isTopTracksMode(null)).toBe(false);
  });

  it('defaults unknown/null values to auto in resolveTopTracksMode', () => {
    expect(resolveTopTracksMode('manual')).toBe('manual');
    expect(resolveTopTracksMode('auto')).toBe('auto');
    expect(resolveTopTracksMode(null)).toBe('auto');
    expect(resolveTopTracksMode(undefined)).toBe('auto');
    expect(resolveTopTracksMode('anything')).toBe('auto');
  });
});
