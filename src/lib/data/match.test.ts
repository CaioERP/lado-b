import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import type { Database } from '@/lib/supabase/database.types';
import { getMatchDetails, getMatchesWithPeople, getSuggestedCommonAlbums } from './match';

const VIEWER_ID = '11111111-1111-4111-8111-111111111111';
const TARGET_ID = '22222222-2222-4222-8222-222222222222';

function makeUuid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

describe('getSuggestedCommonAlbums', () => {
  it('scans past the first 30 rows when the viewer already rated them, respects minScore, and checks visible queue state', async () => {
    const viewerRated = Array.from({ length: 32 }, (_, idx) => ({
      album_id: makeUuid(idx + 1),
      created_at: '2026-12-01T10:00:00.000Z',
    }));

    const targetReviews = Array.from({ length: 35 }, (_, idx) => {
      const id = makeUuid(idx + 1);
      const score = idx < 34 ? 9.5 - Math.floor(idx / 10) * 0.5 : 7.5;
      return {
        album_id: id,
        score,
        album: {
          id,
          title: `Album ${idx + 1}`,
          artist: `Artist ${idx + 1}`,
          year: 2020,
          original_year: null,
          cover_url: null,
        },
      };
    });

    const queueRows = [{ album_id: makeUuid(33), added_at: '2026-12-10T10:00:00.000Z' }];

    let capturedGteScore: number | undefined;

    const from = (table: string) => {
      let rangeFrom = 0;
      let rangeTo = 29;
      let minScore: number | undefined;

      const query = {
        select: () => query,
        eq: () => query,
        in: () => query,
        gte: (_col: string, val: number) => {
          minScore = val;
          capturedGteScore = val;
          return query;
        },
        order: () => query,
        range: (start: number, end: number) => {
          rangeFrom = start;
          rangeTo = end;
          return query;
        },
        then: (onFulfilled: (val: unknown) => unknown) => {
          if (table === 'reviews' && minScore !== undefined) {
            const filtered = targetReviews.filter((r) => r.score >= minScore!);
            return Promise.resolve({
              data: filtered.slice(rangeFrom, rangeTo + 1),
              error: null,
            }).then(onFulfilled);
          }
          if (table === 'reviews') {
            return Promise.resolve({ data: viewerRated, error: null }).then(onFulfilled);
          }
          if (table === 'listen_queue') {
            return Promise.resolve({ data: queueRows, error: null }).then(onFulfilled);
          }
          return Promise.resolve({ data: [], error: null }).then(onFulfilled);
        },
      };
      return query;
    };

    const supabase = { from } as unknown as SupabaseClient<Database>;
    const suggestions = await getSuggestedCommonAlbums(supabase, VIEWER_ID, TARGET_ID, 3, 8);

    expect(capturedGteScore).toBe(8);
    // Album 33 and 34 pass (>= 8); Album 35 has 7.5 so it's excluded by minScore = 8
    expect(suggestions.map((s) => s.albumId)).toEqual([makeUuid(33), makeUuid(34)]);
    expect(suggestions[0]?.inQueue).toBe(true);
    expect(suggestions[1]?.inQueue).toBe(false);
  });

  it('stops at the scan ceiling when the viewer already rated hundreds of rows', async () => {
    const targetReviews = Array.from({ length: 350 }, (_, idx) => {
      const id = makeUuid(idx + 1);
      return {
        album_id: id,
        score: 9.0,
        album: {
          id,
          title: `Album ${idx + 1}`,
          artist: `Artist ${idx + 1}`,
          year: 2020,
          original_year: null,
          cover_url: null,
        },
      };
    });

    const viewerRated = targetReviews.slice(0, 320).map((r) => ({
      album_id: r.album_id,
      created_at: '2026-12-01T10:00:00.000Z',
    }));

    let pageCalls = 0;

    const from = (table: string) => {
      let isTargetQuery = false;
      let rangeFrom = 0;
      let rangeTo = 29;

      const query = {
        select: () => query,
        eq: (_col: string, val: string) => {
          if (val === TARGET_ID) isTargetQuery = true;
          return query;
        },
        in: () => query,
        gte: () => query,
        order: () => query,
        range: (start: number, end: number) => {
          rangeFrom = start;
          rangeTo = end;
          return query;
        },
        then: (onFulfilled: (val: unknown) => unknown) => {
          if (table === 'reviews' && isTargetQuery) {
            pageCalls += 1;
            return Promise.resolve({
              data: targetReviews.slice(rangeFrom, rangeTo + 1),
              error: null,
            }).then(onFulfilled);
          }
          if (table === 'reviews') {
            return Promise.resolve({ data: viewerRated, error: null }).then(onFulfilled);
          }
          return Promise.resolve({ data: [], error: null }).then(onFulfilled);
        },
      };
      return query;
    };

    const supabase = { from } as unknown as SupabaseClient<Database>;
    const suggestions = await getSuggestedCommonAlbums(supabase, VIEWER_ID, TARGET_ID, 3);

    expect(pageCalls).toBe(10); // 10 * 30 = 300 scan ceiling
    expect(suggestions).toEqual([]);
  });
});

describe('getMatchesWithPeople', () => {
  it('caps at 24 people, runs in batches of at most 6, and maps failed calls to null', async () => {
    const ids = Array.from({ length: 30 }, (_, idx) => makeUuid(idx + 100));
    const failId = ids[3]!;
    const throwId = ids[7]!;

    let activeCalls = 0;
    let maxConcurrent = 0;
    let totalCalls = 0;

    const rpc = async (_fn: string, params: { u: string; v: string }) => {
      totalCalls += 1;
      activeCalls += 1;
      maxConcurrent = Math.max(maxConcurrent, activeCalls);
      await Promise.resolve();
      activeCalls -= 1;

      if (params.v === failId) {
        return { data: null, error: { message: 'boom' } };
      }
      if (params.v === throwId) {
        throw new Error('network error');
      }

      return {
        data: [
          {
            common_count: 5,
            s_notas: 80,
            s: 78,
            s_genero: 70,
            final_match: 75.6,
            confidence: 'confiavel',
            mean_abs_diff: 1.2,
            genre_affinity_only: false,
          },
        ],
        error: null,
      };
    };

    const supabase = { rpc } as unknown as SupabaseClient<Database>;
    const result = await getMatchesWithPeople(supabase, VIEWER_ID, ids);

    expect(totalCalls).toBe(24);
    expect(maxConcurrent).toBeLessThanOrEqual(6);
    expect(result.size).toBe(24);
    expect(result.get(ids[0]!)?.finalMatch).toBeCloseTo(75.6, 5);
    expect(result.get(failId)).toBeNull();
    expect(result.get(throwId)).toBeNull();
    expect(result.has(ids[24]!)).toBe(false);
  });
});

describe('getMatchDetails', () => {
  it('parses agreements, clashes, common genres, and divergent genres while dropping invalid entries', async () => {
    const rpc = async () => ({
      data: [
        {
          agreements: [
            {
              album_id: 'alb-1',
              title: 'Acabou Chorare',
              artist: 'Novos Baianos',
              year: '1972',
              cover_url: 'https://img.example/acabou.jpg',
              score_u: '9.5',
              score_v: 9,
              d: 0.5,
              abs_diff: '0.5',
            },
            {
              album_id: 'alb-bad',
              title: '', // invalid empty title
              artist: 'Nobody',
              score_u: 8,
              score_v: 8,
              d: 0,
              abs_diff: 0,
            },
            'not-an-object',
          ],
          clashes: [
            {
              album_id: 'alb-2',
              title: 'Album Two',
              artist: 'Artist Two',
              year: null,
              cover_url: null,
              score_u: 9,
              score_v: 4,
              d: 5,
              abs_diff: 5,
            },
          ],
          common_genres: [
            {
              genre_id: 'gen-1',
              slug: 'mpb',
              name: 'MPB',
              source: null, // defaults to 'deezer'
              affinity_u: '0.9',
              affinity_v: 0.85,
            },
            {
              genre_id: 'gen-bad',
              slug: 'rock',
              // missing name
              affinity_u: 0.5,
              affinity_v: 0.5,
            },
          ],
          divergent_genres: 'not-an-array',
        },
      ],
      error: null,
    });

    const supabase = { rpc } as unknown as SupabaseClient<Database>;
    const details = await getMatchDetails(supabase, VIEWER_ID, TARGET_ID);

    expect(details.agreements).toEqual([
      {
        albumId: 'alb-1',
        title: 'Acabou Chorare',
        artist: 'Novos Baianos',
        year: 1972,
        coverUrl: 'https://img.example/acabou.jpg',
        scoreU: 9.5,
        scoreV: 9,
        d: 0.5,
        absDiff: 0.5,
      },
    ]);
    expect(details.clashes).toEqual([
      {
        albumId: 'alb-2',
        title: 'Album Two',
        artist: 'Artist Two',
        year: null,
        coverUrl: null,
        scoreU: 9,
        scoreV: 4,
        d: 5,
        absDiff: 5,
      },
    ]);
    expect(details.commonGenres).toEqual([
      {
        genreId: 'gen-1',
        slug: 'mpb',
        name: 'MPB',
        source: 'deezer',
        affinityU: 0.9,
        affinityV: 0.85,
      },
    ]);
    expect(details.divergentGenres).toEqual([]);
  });
});
