import { describe, expect, expectTypeOf, it } from 'vitest';
import { arrayOf, field, num, object, optional, str, withDefault } from './json-decode';

describe('json-decode', () => {
  it('accepts finite numbers and numeric strings', () => {
    expect(num(7)).toBe(7);
    expect(num('7.5')).toBe(7.5);
    expect(num('')).toBeNull();
    expect(num('  ')).toBeNull();
    expect(num('abc')).toBeNull();
    expect(num(Number.NaN)).toBeNull();
    expect(num(Number.POSITIVE_INFINITY)).toBeNull();
    expect(num(null)).toBeNull();
  });

  it('rejects blank strings without trimming valid ones', () => {
    expect(str(' a ')).toBe(' a ');
    expect(str('   ')).toBeNull();
    expect(str('')).toBeNull();
    expect(str(3)).toBeNull();
  });

  it('maps fields and invalidates the object when a required field is missing', () => {
    const decodeAlbum = object({
      albumId: field('album_id', str),
      year: optional(num),
    });

    const decoded = decodeAlbum({ album_id: 'x' });
    expect(decoded).toEqual({ albumId: 'x', year: null });
    expectTypeOf(decoded).toEqualTypeOf<{ albumId: string; year: number | null } | null>();

    expect(decodeAlbum({})).toBeNull();
    expect(decodeAlbum([])).toBeNull();
    expect(decodeAlbum(null)).toBeNull();

    const decodePair = object({ a: str, b: optional(num) });
    expectTypeOf(decodePair({})).toEqualTypeOf<{ a: string; b: number | null } | null>();
  });

  it('applies defaults without invalidating the parent', () => {
    const decodeCounter = object({
      n: withDefault(num, 0),
    });

    expect(decodeCounter({})).toEqual({ n: 0 });
    expect(decodeCounter({ n: 'invalid' })).toEqual({ n: 0 });
    expect(decodeCounter({ n: '12' })).toEqual({ n: 12 });
  });

  it('drops invalid array items and keeps the rest', () => {
    const decodeList = arrayOf(object({ a: str }));

    expect(decodeList([{ a: 'x' }, { a: '' }, 3, { a: 'y' }])).toEqual([{ a: 'x' }, { a: 'y' }]);
    expect(arrayOf(str)('x')).toEqual([]);
  });
});
