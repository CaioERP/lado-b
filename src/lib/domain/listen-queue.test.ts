import { describe, expect, it } from 'vitest';
import {
  formatAlbumDuration,
  getQueueFilterCounts,
  getVisibleQueueFilters,
  isQueueItemVisible,
  matchesQueueFilter,
  resolveActiveQueueFilter,
  sumTrackDurations,
  type QueueFilterable,
} from './listen-queue';

function item(durationSeconds: number | null, recommended = false): QueueFilterable {
  return { durationSeconds, recommendedBy: recommended ? { id: 'u' } : null };
}

describe('sumTrackDurations', () => {
  it('sums the durations of every track', () => {
    expect(sumTrackDurations([180, 200, 20])).toBe(400);
  });

  it('is null without tracks', () => {
    expect(sumTrackDurations([])).toBeNull();
  });

  it('is null when any track has no duration', () => {
    expect(sumTrackDurations([180, null, 200])).toBeNull();
    expect(sumTrackDurations([180, undefined])).toBeNull();
  });
});

describe('isQueueItemVisible', () => {
  const addedAt = '2026-12-20T10:00:00+00:00';

  it('shows albums that were never rated', () => {
    expect(isQueueItemVisible(addedAt, null)).toBe(true);
  });

  it('hides albums rated after they were saved (legacy rows)', () => {
    expect(isQueueItemVisible(addedAt, '2026-12-21T10:00:00+00:00')).toBe(false);
  });

  it('shows albums rated before they were saved again (relisten)', () => {
    expect(isQueueItemVisible(addedAt, '2026-12-10T10:00:00+00:00')).toBe(true);
  });

  it('compares instants, not strings', () => {
    // Same instant in different offsets/precision; as strings the review would sort after.
    expect(
      isQueueItemVisible('2026-12-20T10:00:00.123456+00:00', '2026-12-20T07:00:00.5-03:00'),
    ).toBe(false);
    expect(isQueueItemVisible('2026-12-20T10:00:00+00:00', '2026-12-20T07:00:00-03:00')).toBe(true);
  });

  it('keeps the album when a date cannot be parsed', () => {
    expect(isQueueItemVisible('not a date', '2026-12-21T10:00:00+00:00')).toBe(true);
  });
});

describe('matchesQueueFilter', () => {
  it('keeps everything on "all"', () => {
    expect(matchesQueueFilter(item(null), 'all')).toBe(true);
  });

  it('matches only recommended albums on "recommended"', () => {
    expect(matchesQueueFilter(item(null, true), 'recommended')).toBe(true);
    expect(matchesQueueFilter(item(null, false), 'recommended')).toBe(false);
  });

  it('includes exactly 45 min on "short" and excludes unknown length', () => {
    expect(matchesQueueFilter(item(45 * 60), 'short')).toBe(true);
    expect(matchesQueueFilter(item(45 * 60 + 1), 'short')).toBe(false);
    expect(matchesQueueFilter(item(null), 'short')).toBe(false);
  });
});

describe('getQueueFilterCounts', () => {
  it('counts the whole queue per filter', () => {
    const counts = getQueueFilterCounts([
      item(600, true),
      item(null, true),
      item(4000),
      item(2000),
    ]);
    expect(counts).toEqual({ all: 4, recommended: 2, short: 2 });
  });
});

describe('getVisibleQueueFilters', () => {
  it('hides the row with fewer than 4 albums', () => {
    expect(getVisibleQueueFilters({ all: 3, recommended: 2, short: 3 })).toEqual([]);
  });

  it('hides the row when no filter besides "all" is useful', () => {
    expect(getVisibleQueueFilters({ all: 6, recommended: 0, short: 0 })).toEqual([]);
  });

  it('drops chips with zero albums', () => {
    expect(getVisibleQueueFilters({ all: 6, recommended: 0, short: 2 })).toEqual(['all', 'short']);
    expect(getVisibleQueueFilters({ all: 6, recommended: 1, short: 0 })).toEqual([
      'all',
      'recommended',
    ]);
  });

  it('shows every chip in order when all are useful', () => {
    expect(getVisibleQueueFilters({ all: 6, recommended: 1, short: 2 })).toEqual([
      'all',
      'recommended',
      'short',
    ]);
  });
});

describe('resolveActiveQueueFilter', () => {
  it('falls back to "all" when the active filter has no albums', () => {
    expect(resolveActiveQueueFilter('short', { all: 3, recommended: 1, short: 0 })).toBe('all');
  });

  it('keeps a filter that still has albums', () => {
    expect(resolveActiveQueueFilter('short', { all: 5, recommended: 1, short: 2 })).toBe('short');
  });
});

describe('formatAlbumDuration', () => {
  it('formats minutes and hours', () => {
    expect(formatAlbumDuration(42 * 60)).toBe('42 min');
    expect(formatAlbumDuration(72 * 60)).toBe('1 h 12 min');
    expect(formatAlbumDuration(2 * 3600)).toBe('2 h');
  });

  it('rounds to the nearest minute', () => {
    expect(formatAlbumDuration(42 * 60 + 40)).toBe('43 min');
  });

  it('is null when the length is unknown', () => {
    expect(formatAlbumDuration(null)).toBeNull();
    expect(formatAlbumDuration(0)).toBeNull();
  });
});
