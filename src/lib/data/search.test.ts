import { beforeEach, describe, expect, it, vi } from 'vitest';

const searchDeezerAlbums = vi.fn();
const searchDeezerArtists = vi.fn();
const searchDeezerTracks = vi.fn();
const getFollowingIdSet = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('@/lib/catalog/deezer', () => ({
  searchDeezerAlbums: (...args: unknown[]) => searchDeezerAlbums(...args),
  searchDeezerArtists: (...args: unknown[]) => searchDeezerArtists(...args),
  searchDeezerTracks: (...args: unknown[]) => searchDeezerTracks(...args),
}));

vi.mock('@/lib/data/profiles', () => ({
  getFollowingIdSet: (...args: unknown[]) => getFollowingIdSet(...args),
}));

vi.mock('@/lib/i18n/server', () => ({
  getLocale: async () => 'pt-BR',
}));

import { getSearchAlbumStates, runUnifiedSearch } from './search';

function makeSupabaseMock(options: {
  albumRows?: unknown[];
  queueRows?: unknown[];
  peopleRows?: unknown[] | null;
  peopleError?: boolean;
}) {
  const from = vi.fn((table: string) => {
    const chain = {
      select: () => chain,
      in: () => chain,
      eq: () => chain,
      then: (onFulfilled: (val: unknown) => unknown) => {
        if (table === 'albums') {
          return Promise.resolve({ data: options.albumRows ?? [], error: null }).then(onFulfilled);
        }
        if (table === 'listen_queue') {
          return Promise.resolve({ data: options.queueRows ?? [], error: null }).then(onFulfilled);
        }
        return Promise.resolve({ data: [], error: null }).then(onFulfilled);
      },
    };
    return chain;
  });

  const rpc = vi.fn(async () => {
    if (options.peopleError) {
      return { data: null, error: { message: 'rpc failed' } };
    }
    return { data: options.peopleRows ?? [], error: null };
  });

  return { from, rpc } as unknown as Parameters<typeof getSearchAlbumStates>[0];
}

describe('getSearchAlbumStates', () => {
  it('resolves local album id, score, originalYear and visible queue state in two queries', async () => {
    const supabase = makeSupabaseMock({
      albumRows: [
        {
          id: 'alb-1',
          deezer_id: 101,
          year: 2001,
          original_year: 2001,
          reviews: [],
        },
        {
          id: 'alb-2',
          deezer_id: 102,
          year: 1972,
          original_year: 1972,
          reviews: [{ score: 9.5, user_id: 'viewer', created_at: '2026-02-01T00:00:00Z' }],
        },
      ],
      queueRows: [
        { album_id: 'alb-1', added_at: '2026-02-05T00:00:00Z' },
        // Legacy hidden queue row: rated AFTER added_at.
        { album_id: 'alb-2', added_at: '2026-01-01T00:00:00Z' },
      ],
    });

    const states = await getSearchAlbumStates(supabase, 'viewer', [101, 102, 103]);
    expect(states.get(101)).toEqual({
      albumId: 'alb-1',
      score: null,
      originalYear: 2001,
      inQueue: true,
    });
    expect(states.get(102)).toEqual({
      albumId: 'alb-2',
      score: 9.5,
      originalYear: 1972,
      inQueue: false,
    });
    expect(states.get(103)).toBeUndefined();
  });
});

describe('runUnifiedSearch', () => {
  beforeEach(() => {
    searchDeezerAlbums.mockReset();
    searchDeezerArtists.mockReset();
    searchDeezerTracks.mockReset();
    getFollowingIdSet.mockReset();
    getFollowingIdSet.mockResolvedValue(new Set<string>());
  });

  it('skips Deezer sources when query starts with @', async () => {
    const supabase = makeSupabaseMock({
      peopleRows: [
        {
          id: 'u-theo',
          username: 'theo',
          display_name: 'Theo',
          avatar_url: null,
          avatar_color: '#111111',
        },
      ],
    });

    const result = await runUnifiedSearch(supabase, 'viewer', '@theo', 'tudo');
    expect(searchDeezerAlbums).not.toHaveBeenCalled();
    expect(searchDeezerArtists).not.toHaveBeenCalled();
    expect(searchDeezerTracks).not.toHaveBeenCalled();
    expect(result.handleOnly).toBe(true);
    expect(result.sectionOrder).toEqual(['people']);
    expect(result.people).toEqual({
      status: 'ok',
      data: [
        {
          id: 'u-theo',
          username: 'theo',
          displayName: 'Theo',
          avatarUrl: null,
          avatarColor: '#111111',
          isFollowing: false,
        },
      ],
    });
  });

  it('isolates per-source errors and flags allFailed only when every active source fails', async () => {
    searchDeezerArtists.mockResolvedValue({ ok: true, data: [] });
    searchDeezerAlbums.mockResolvedValue({ ok: false, reason: 'timeout', message: 'Timeout' });
    searchDeezerTracks.mockResolvedValue({
      ok: true,
      data: [
        {
          deezerTrackId: 1,
          title: 'Baby',
          durationS: 210,
          artist: 'Gal Costa',
          albumDeezerId: 99,
          albumTitle: 'Gal Costa',
          coverUrl: null,
        },
      ],
    });

    const partialSupabase = makeSupabaseMock({ peopleRows: [] });
    const partial = await runUnifiedSearch(partialSupabase, 'viewer', 'baby', 'tudo');
    expect(partial.allFailed).toBe(false);
    expect(partial.albums).toEqual({ status: 'error', message: 'Timeout' });
    expect(partial.songs.status).toBe('ok');
    expect(partial.sectionOrder).toEqual(['songs']);

    searchDeezerArtists.mockResolvedValue({ ok: false, reason: 'timeout', message: 'Timeout' });
    searchDeezerTracks.mockResolvedValue({ ok: false, reason: 'timeout', message: 'Timeout' });
    const allFailSupabase = makeSupabaseMock({ peopleError: true });
    const failed = await runUnifiedSearch(allFailSupabase, 'viewer', 'baby', 'tudo');
    expect(failed.allFailed).toBe(true);
  });
});
