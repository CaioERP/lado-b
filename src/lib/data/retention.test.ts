import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import type { Database } from '@/lib/supabase/database.types';
import { getGroupRetrospective, getPersonalRetrospective, getRetrospectiveWall } from './retention';

const VIEWER_ID = '11111111-1111-4111-8111-111111111111';
const GROUP_ID = '22222222-2222-4222-8222-222222222222';

describe('getPersonalRetrospective & getGroupRetrospective refTime forwarding', () => {
  it('passes ref_time to personal_retrospective only when provided', async () => {
    const calls: Array<{ fn: string; params: Record<string, unknown> }> = [];
    const rpc = async (fn: string, params: Record<string, unknown>) => {
      calls.push({ fn, params });
      return {
        data: [
          {
            normalized_period: 'ano',
            period_start: '2025-01-01T03:00:00Z',
            period_end: '2026-01-01T03:00:00Z',
            review_count: 1,
            average_score: 9.0,
            best_album: null,
            worst_album: null,
            score_distribution: [],
            top_genres: [],
            top_match: null,
          },
        ],
        error: null,
      };
    };

    const supabase = { rpc } as unknown as SupabaseClient<Database>;
    await getPersonalRetrospective(supabase, 'ano');
    await getPersonalRetrospective(supabase, 'ano', new Date('2026-01-01T02:59:59.999Z'));

    expect(calls).toEqual([
      { fn: 'personal_retrospective', params: { period_key: 'ano' } },
      {
        fn: 'personal_retrospective',
        params: { period_key: 'ano', ref_time: '2026-01-01T02:59:59.999Z' },
      },
    ]);
  });

  it('passes ref_time to group_retrospective only when provided', async () => {
    const calls: Array<{ fn: string; params: Record<string, unknown> }> = [];
    const rpc = async (fn: string, params: Record<string, unknown>) => {
      calls.push({ fn, params });
      return {
        data: [
          {
            normalized_period: 'mes',
            period_start: '2026-11-01T03:00:00Z',
            period_end: '2026-12-01T03:00:00Z',
            review_count: 2,
            average_score: 8.5,
            best_album: null,
            worst_album: null,
            score_distribution: [],
            top_genres: [],
            most_active_member: null,
            round_results: [],
            polemica: null,
          },
        ],
        error: null,
      };
    };

    const supabase = { rpc } as unknown as SupabaseClient<Database>;
    await getGroupRetrospective(supabase, GROUP_ID, 'mes');
    await getGroupRetrospective(supabase, GROUP_ID, 'mes', '2026-12-01T02:59:59.999Z');

    expect(calls).toEqual([
      {
        fn: 'group_retrospective',
        params: { target_group_id: GROUP_ID, period_key: 'mes' },
      },
      {
        fn: 'group_retrospective',
        params: {
          target_group_id: GROUP_ID,
          period_key: 'mes',
          ref_time: '2026-12-01T02:59:59.999Z',
        },
      },
    ]);
  });
});

describe('getRetrospectiveWall', () => {
  it('filters [start, end) bounds, breaks ties matching best_album (score desc, created_at desc, title asc), and applies limit', async () => {
    const allRows = [
      // Before start (excluded)
      {
        album_id: '00000000-0000-4000-8000-000000000001',
        score: 10,
        created_at: '2026-10-31T23:59:59.000Z',
        album: {
          id: '00000000-0000-4000-8000-000000000001',
          title: 'Too Early',
          artist: 'A',
          cover_url: null,
        },
      },
      // At exact start (included!) + tied 9.5 & same timestamp -> Zebra vs Alpha
      {
        album_id: '00000000-0000-4000-8000-000000000002',
        score: 9.5,
        created_at: '2026-11-01T03:00:00.000Z',
        album: {
          id: '00000000-0000-4000-8000-000000000002',
          title: 'Zebra',
          artist: 'Z',
          cover_url: null,
        },
      },
      {
        album_id: '00000000-0000-4000-8000-000000000003',
        score: 9.5,
        created_at: '2026-11-01T03:00:00.000Z',
        album: {
          id: '00000000-0000-4000-8000-000000000003',
          title: 'Alpha',
          artist: 'A',
          cover_url: null,
        },
      },
      // Tied 9.5, more recent -> beats Alpha and Zebra (must be index 0, matching best_album!)
      {
        album_id: '00000000-0000-4000-8000-000000000004',
        score: 9.5,
        created_at: '2026-11-10T15:00:00.000Z',
        album: {
          id: '00000000-0000-4000-8000-000000000004',
          title: 'Recent Tie',
          artist: 'R',
          cover_url: null,
        },
      },
      // Lower score
      {
        album_id: '00000000-0000-4000-8000-000000000005',
        score: 8.0,
        created_at: '2026-11-15T15:00:00.000Z',
        album: {
          id: '00000000-0000-4000-8000-000000000005',
          title: 'Lower',
          artist: 'L',
          cover_url: null,
        },
      },
      // At exact end (excluded!)
      {
        album_id: '00000000-0000-4000-8000-000000000006',
        score: 10,
        created_at: '2026-12-01T03:00:00.000Z',
        album: {
          id: '00000000-0000-4000-8000-000000000006',
          title: 'At Exclusive End',
          artist: 'E',
          cover_url: null,
        },
      },
    ];

    let capturedStart: string | undefined;
    let capturedEnd: string | undefined;

    const from = () => {
      let gteIso: string | undefined;
      let ltIso: string | undefined;
      const query = {
        select: () => query,
        eq: () => query,
        gte: (_col: string, val: string) => {
          gteIso = val;
          capturedStart = val;
          return query;
        },
        lt: (_col: string, val: string) => {
          ltIso = val;
          capturedEnd = val;
          return query;
        },
        order: () => query,
        range: (start: number, end: number) => {
          const filtered = allRows.filter((row) => {
            if (gteIso && row.created_at < gteIso) return false;
            if (ltIso && row.created_at >= ltIso) return false;
            return true;
          });
          return Promise.resolve({ data: filtered.slice(start, end + 1), error: null });
        },
      };
      return query;
    };

    const supabase = { from } as unknown as SupabaseClient<Database>;
    const bounds = {
      start: new Date('2026-11-01T03:00:00.000Z'),
      end: new Date('2026-12-01T03:00:00.000Z'),
    };

    const allInPeriod = await getRetrospectiveWall(supabase, VIEWER_ID, bounds);
    expect(capturedStart).toBe('2026-11-01T03:00:00.000Z');
    expect(capturedEnd).toBe('2026-12-01T03:00:00.000Z');
    expect(allInPeriod.map((item) => item.title)).toEqual([
      'Recent Tie',
      'Alpha',
      'Zebra',
      'Lower',
    ]);

    const limited = await getRetrospectiveWall(supabase, VIEWER_ID, bounds, 3);
    expect(limited.map((item) => item.title)).toEqual(['Recent Tie', 'Alpha', 'Zebra']);
  });
});
