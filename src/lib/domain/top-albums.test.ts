import { describe, expect, it } from 'vitest';
import {
  isTopAlbumsSize,
  resolveTopAlbumsMode,
  resolveTopAlbumsSize,
  selectAutoTopAlbums,
  TOP_ALBUMS_LIMIT,
  TOP_ALBUMS_SIZES,
  validateTopAlbumsMode,
  type AutoTopAlbumCandidate,
} from './top-albums';

function makeCandidate(
  albumId: string,
  score: number,
  createdAt: string,
  overrides: Partial<AutoTopAlbumCandidate> = {},
): AutoTopAlbumCandidate {
  return {
    albumId,
    title: `Album ${albumId}`,
    artist: `Artist ${albumId}`,
    year: 2020,
    coverUrl: null,
    score,
    createdAt,
    ...overrides,
  };
}

describe('top-albums domain helpers', () => {
  describe('validateTopAlbumsMode & resolveTopAlbumsMode', () => {
    it('validates auto and manual case-insensitively and rejects invalid inputs', () => {
      expect(validateTopAlbumsMode('auto')).toEqual({ ok: true, value: 'auto' });
      expect(validateTopAlbumsMode('manual')).toEqual({ ok: true, value: 'manual' });
      expect(validateTopAlbumsMode('  MANUAL  ')).toEqual({ ok: true, value: 'manual' });

      expect(validateTopAlbumsMode('')).toMatchObject({ ok: false });
      expect(validateTopAlbumsMode('custom')).toMatchObject({ ok: false });
      expect(validateTopAlbumsMode(null)).toMatchObject({ ok: false });
      expect(validateTopAlbumsMode(123)).toMatchObject({ ok: false });
    });

    it('defaults unknown/null values to auto in resolveTopAlbumsMode', () => {
      expect(resolveTopAlbumsMode('manual')).toBe('manual');
      expect(resolveTopAlbumsMode('auto')).toBe('auto');
      expect(resolveTopAlbumsMode(null)).toBe('auto');
      expect(resolveTopAlbumsMode(undefined)).toBe('auto');
      expect(resolveTopAlbumsMode('anything-else')).toBe('auto');
    });
  });

  describe('resolveTopAlbumsSize & isTopAlbumsSize', () => {
    it('accepts 4, 8, and 10 and defaults anything else to 4', () => {
      expect(TOP_ALBUMS_SIZES).toEqual([4, 8, 10]);
      expect(TOP_ALBUMS_LIMIT).toBe(10);

      expect(isTopAlbumsSize(4)).toBe(true);
      expect(isTopAlbumsSize(8)).toBe(true);
      expect(isTopAlbumsSize(10)).toBe(true);
      expect(isTopAlbumsSize(5)).toBe(false);
      expect(isTopAlbumsSize('8')).toBe(false);

      expect(resolveTopAlbumsSize(4)).toBe(4);
      expect(resolveTopAlbumsSize(8)).toBe(8);
      expect(resolveTopAlbumsSize(10)).toBe(10);
      expect(resolveTopAlbumsSize(5)).toBe(4);
      expect(resolveTopAlbumsSize(0)).toBe(4);
      expect(resolveTopAlbumsSize(null)).toBe(4);
      expect(resolveTopAlbumsSize(undefined)).toBe(4);
      expect(resolveTopAlbumsSize('8')).toBe(4);
    });
  });

  describe('selectAutoTopAlbums', () => {
    it('orders by highest score first and returns top 4 with 1-based positions', () => {
      const input: AutoTopAlbumCandidate[] = [
        makeCandidate('a', 7.5, '2026-12-01T10:00:00Z'),
        makeCandidate('b', 9.5, '2026-12-02T10:00:00Z'),
        makeCandidate('c', 6.0, '2026-12-03T10:00:00Z'),
        makeCandidate('d', 10.0, '2026-12-04T10:00:00Z'),
        makeCandidate('e', 8.5, '2026-12-05T10:00:00Z'),
        makeCandidate('f', 9.0, '2026-12-06T10:00:00Z'),
      ];
      const snapshot = [...input];

      const result = selectAutoTopAlbums(input);

      expect(
        result.map((item) => ({ pos: item.position, id: item.albumId, score: item.score })),
      ).toEqual([
        { pos: 1, id: 'd', score: 10.0 },
        { pos: 2, id: 'b', score: 9.5 },
        { pos: 3, id: 'f', score: 9.0 },
        { pos: 4, id: 'e', score: 8.5 },
      ]);
      // Input array must not be mutated
      expect(input).toEqual(snapshot);
    });

    it('breaks score ties by most recent review first', () => {
      const input: AutoTopAlbumCandidate[] = [
        makeCandidate('oldest-95', 9.5, '2026-11-01T08:00:00Z'),
        makeCandidate('newest-95', 9.5, '2026-12-10T22:00:00Z'),
        makeCandidate('middle-95', 9.5, '2026-12-05T12:00:00Z'),
        makeCandidate('older-85', 8.5, '2026-12-01T12:00:00Z'),
        makeCandidate('newer-85', 8.5, '2026-12-11T12:00:00Z'),
      ];

      const result = selectAutoTopAlbums(input);

      expect(result.map((item) => item.albumId)).toEqual([
        'newest-95',
        'middle-95',
        'oldest-95',
        'newer-85',
      ]);
      expect(result.map((item) => item.position)).toEqual([1, 2, 3, 4]);
    });

    it('uses albumId ascending as deterministic tie-breaker when score and createdAt match', () => {
      const sameTime = '2026-12-10T12:00:00Z';
      const input: AutoTopAlbumCandidate[] = [
        makeCandidate('album-c', 9.0, sameTime),
        makeCandidate('album-a', 9.0, sameTime),
        makeCandidate('album-b', 9.0, sameTime),
      ];

      const result = selectAutoTopAlbums(input);

      expect(result.map((item) => item.albumId)).toEqual(['album-a', 'album-b', 'album-c']);
    });

    it('returns fewer than 4 items when the user has fewer than 4 visible reviews', () => {
      expect(selectAutoTopAlbums([])).toEqual([]);

      const one = selectAutoTopAlbums([makeCandidate('only', 8.0, '2026-12-01T00:00:00Z')]);
      expect(one).toHaveLength(1);
      expect(one[0]).toMatchObject({ position: 1, albumId: 'only', score: 8.0 });

      const two = selectAutoTopAlbums([
        makeCandidate('low', 6.5, '2026-12-02T00:00:00Z'),
        makeCandidate('high', 9.0, '2026-12-01T00:00:00Z'),
      ]);
      expect(two.map((item) => item.albumId)).toEqual(['high', 'low']);
      expect(two.map((item) => item.position)).toEqual([1, 2]);
    });

    it('deduplicates albumId entries keeping the highest-ranked review and ignores non-finite scores', () => {
      const input: AutoTopAlbumCandidate[] = [
        makeCandidate('dup', 7.0, '2026-12-01T00:00:00Z'),
        makeCandidate('dup', 9.5, '2026-12-02T00:00:00Z'),
        makeCandidate('bad', Number.NaN, '2026-12-03T00:00:00Z'),
        makeCandidate('good', 8.0, '2026-12-03T00:00:00Z'),
      ];

      const result = selectAutoTopAlbums(input);

      expect(result.map((item) => ({ id: item.albumId, score: item.score }))).toEqual([
        { id: 'dup', score: 9.5 },
        { id: 'good', score: 8.0 },
      ]);
    });
  });
});
