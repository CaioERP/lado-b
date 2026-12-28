import { describe, expect, it, vi } from 'vitest';
import { fetchAllPages } from './fetch-all-pages';

function pagedSource(total: number, serverCap: number) {
  const rows = Array.from({ length: total }, (_, index) => index);
  return vi.fn(async (from: number, to: number) => ({
    data: rows.slice(from, Math.min(to + 1, from + serverCap)),
    error: null,
  }));
}

describe('fetchAllPages', () => {
  it('reads every row across several full pages', async () => {
    const source = pagedSource(2500, 1000);
    const result = await fetchAllPages(source, 1000);
    expect(result.error).toBeNull();
    expect(result.data).toHaveLength(2500);
    expect(result.data[2499]).toBe(2499);
    expect(source.mock.calls.map(([from, to]) => [from, to])).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
      [2500, 3499],
    ]);
  });

  it('keeps reading when the server caps pages below the requested size', async () => {
    const result = await fetchAllPages(pagedSource(1200, 500), 1000);
    expect(result.data).toEqual(Array.from({ length: 1200 }, (_, index) => index));
  });

  it('returns an empty list for an empty table with one request', async () => {
    const source = pagedSource(0, 1000);
    const result = await fetchAllPages(source);
    expect(result).toEqual({ data: [], error: null });
    expect(source).toHaveBeenCalledTimes(1);
  });

  it('stops at the first error and returns no partial rows', async () => {
    const failure = { message: 'boom' };
    const source = vi
      .fn()
      .mockResolvedValueOnce({ data: [1, 2], error: null })
      .mockResolvedValueOnce({ data: null, error: failure });
    const result = await fetchAllPages(source, 2);
    expect(result).toEqual({ data: [], error: failure });
  });
});
