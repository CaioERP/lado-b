import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ListenQueueItem } from '@/lib/data/reviews';
import type { Database } from '@/lib/supabase/database.types';

const getViewerListenQueue = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('@/lib/data/reviews', () => ({
  getViewerListenQueue: (...args: unknown[]) => getViewerListenQueue(...args),
}));

import { getRoundPickSuggestions } from './round-suggestions';

const GROUP_ID = '11111111-1111-4111-8111-111111111111';
const VIEWER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '33333333-3333-4333-8333-333333333333';

function makeQueueItem(
  albumId: string,
  deezerId: number,
  overrides: Partial<ListenQueueItem> = {},
): ListenQueueItem {
  return {
    albumId,
    addedAt: '2026-12-20T10:00:00Z',
    viewerScore: null,
    durationSeconds: 2400,
    recommendedBy: null,
    album: {
      id: albumId,
      deezerId,
      title: `Queue ${albumId}`,
      artist: 'Artist Q',
      year: 2021,
      coverUrl: null,
      deezerUrl: null,
    },
    ...overrides,
  };
}

function makeSupabaseMock(options: {
  statsSelectCapture?: (cols: string) => void;
  statsRows?: unknown[] | null;
  statsError?: boolean;
  roundRows?: Array<{ album_id: string | null }> | null;
  roundsError?: boolean;
}) {
  const from = vi.fn((table: string) => {
    const chain = {
      select: (cols: string) => {
        if (table === 'group_album_stats' && options.statsSelectCapture) {
          options.statsSelectCapture(cols);
        }
        return chain;
      },
      eq: () => chain,
      not: () => chain,
      then: (onFulfilled: (val: unknown) => unknown) => {
        if (table === 'group_album_stats') {
          if (options.statsError) {
            return Promise.resolve({ data: null, error: { message: 'stats failed' } }).then(
              onFulfilled,
            );
          }
          return Promise.resolve({ data: options.statsRows ?? [], error: null }).then(onFulfilled);
        }
        if (table === 'rounds') {
          if (options.roundsError) {
            return Promise.resolve({ data: null, error: { message: 'rounds failed' } }).then(
              onFulfilled,
            );
          }
          return Promise.resolve({ data: options.roundRows ?? [], error: null }).then(onFulfilled);
        }
        return Promise.resolve({ data: [], error: null }).then(onFulfilled);
      },
    };
    return chain;
  });

  return { from } as unknown as SupabaseClient<Database>;
}

describe('getRoundPickSuggestions', () => {
  beforeEach(() => {
    getViewerListenQueue.mockReset();
  });

  it('returns empty lists without querying when groupId is not a valid UUID', async () => {
    const supabase = makeSupabaseMock({});
    const result = await getRoundPickSuggestions(supabase, 'not-a-uuid', VIEWER_ID);

    expect(result).toEqual({ queue: [], indications: [] });
    expect(getViewerListenQueue).not.toHaveBeenCalled();
  });

  it('combines queue and indications, excludes played albums and own added_by name, and never selects average_score', async () => {
    let selectedStatsCols = '';
    getViewerListenQueue.mockResolvedValue([
      makeQueueItem('alb-played', 100),
      makeQueueItem('alb-both', 101, {
        viewerScore: 8.5,
        recommendedBy: {
          id: OTHER_ID,
          username: 'ana',
          displayName: 'Ana',
          avatarUrl: null,
          avatarColor: '#111',
          score: 9,
        },
      }),
    ]);

    const supabase = makeSupabaseMock({
      statsSelectCapture: (cols) => {
        selectedStatsCols = cols;
      },
      statsRows: [
        {
          album_id: 'alb-both',
          deezer_id: 101,
          title: 'Both',
          artist: 'Artist B',
          year: 2020,
          cover_url: null,
          added_by: OTHER_ID,
          added_by_display_name: 'Ana',
          added_at: '2026-12-10T10:00:00Z',
          rated_count: 0,
          viewer_score: 8.5,
        },
        {
          album_id: 'alb-self',
          deezer_id: 102,
          title: 'Self Indication',
          artist: 'Artist S',
          year: 1999,
          cover_url: 'https://img/self.jpg',
          added_by: VIEWER_ID,
          added_by_display_name: 'Nina',
          added_at: '2026-12-11T10:00:00Z',
          rated_count: 2,
          viewer_score: null,
        },
        {
          album_id: 'alb-other',
          deezer_id: 103,
          title: 'Other Indication',
          artist: 'Artist O',
          year: 1977,
          cover_url: 'https://img/other.jpg',
          added_by: OTHER_ID,
          added_by_display_name: 'Léo',
          added_at: '2026-12-12T10:00:00Z',
          rated_count: 1,
          viewer_score: 9,
        },
      ],
      roundRows: [{ album_id: 'alb-played' }],
    });

    const result = await getRoundPickSuggestions(supabase, GROUP_ID, VIEWER_ID);

    expect(selectedStatsCols).not.toContain('average_score');
    expect(result.queue).toEqual([
      {
        albumId: 'alb-both',
        deezerId: 101,
        title: 'Queue alb-both',
        artist: 'Artist Q',
        year: 2021,
        coverUrl: null,
        viewerScore: 8.5,
        suggestedBy: 'Ana',
      },
    ]);
    expect(result.indications).toEqual([
      {
        albumId: 'alb-other',
        deezerId: 103,
        title: 'Other Indication',
        artist: 'Artist O',
        year: 1977,
        coverUrl: 'https://img/other.jpg',
        viewerScore: 9,
        suggestedBy: 'Léo',
      },
      {
        albumId: 'alb-self',
        deezerId: 102,
        title: 'Self Indication',
        artist: 'Artist S',
        year: 1999,
        coverUrl: 'https://img/self.jpg',
        viewerScore: null,
        suggestedBy: null,
      },
    ]);
  });

  it('returns both lists empty when rounds query fails (fail-closed)', async () => {
    getViewerListenQueue.mockResolvedValue([makeQueueItem('alb-1', 101)]);
    const supabase = makeSupabaseMock({
      statsRows: [
        {
          album_id: 'alb-2',
          deezer_id: 102,
          title: 'Indicated',
          artist: 'Artist',
          year: 2020,
          cover_url: null,
          added_by: OTHER_ID,
          added_by_display_name: 'Léo',
          added_at: '2026-12-12T10:00:00Z',
          rated_count: 0,
          viewer_score: null,
        },
      ],
      roundsError: true,
    });

    const result = await getRoundPickSuggestions(supabase, GROUP_ID, VIEWER_ID);
    expect(result).toEqual({ queue: [], indications: [] });
  });

  it('returns empty indications and keeps queue when group_album_stats fails', async () => {
    getViewerListenQueue.mockResolvedValue([
      makeQueueItem('alb-played', 100),
      makeQueueItem('alb-1', 101),
    ]);
    const supabase = makeSupabaseMock({
      statsError: true,
      roundRows: [{ album_id: 'alb-played' }],
    });

    const result = await getRoundPickSuggestions(supabase, GROUP_ID, VIEWER_ID);
    expect(result.queue.map((item) => item.albumId)).toEqual(['alb-1']);
    expect(result.indications).toEqual([]);
  });

  it('returns empty queue and keeps indications when queue lookup rejects', async () => {
    getViewerListenQueue.mockRejectedValue(new Error('queue failed'));
    const supabase = makeSupabaseMock({
      statsRows: [
        {
          album_id: 'alb-2',
          deezer_id: 102,
          title: 'Indicated',
          artist: 'Artist',
          year: 2020,
          cover_url: null,
          added_by: OTHER_ID,
          added_by_display_name: 'Léo',
          added_at: '2026-12-12T10:00:00Z',
          rated_count: 0,
          viewer_score: null,
        },
      ],
      roundRows: [],
    });

    const result = await getRoundPickSuggestions(supabase, GROUP_ID, VIEWER_ID);
    expect(result.queue).toEqual([]);
    expect(result.indications.map((item) => item.albumId)).toEqual(['alb-2']);
  });
});
