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

describe('retrospective RPC JSON parsing', () => {
  it('parses personal retrospective highlights, distribution, top genres, and top match, dropping invalid list items and missing required fields', async () => {
    const validRow = {
      normalized_period: 'ano',
      period_start: '2026-01-01T03:00:00Z',
      period_end: '2027-01-01T03:00:00Z',
      review_count: 3,
      average_score: '8.5',
      best_album: {
        album_id: 'alb-1',
        title: 'Clube da Esquina',
        artist: 'Milton Nascimento',
        year: '1972',
        cover_url: 'https://img.example/1.jpg',
        score: '9.5',
        rating_count: 4,
      },
      worst_album: {
        album_id: 'alb-2',
        // missing required title
        artist: 'Artist',
        score: 4,
      },
      score_distribution: [
        { score: '9.5', count: 2 },
        { score: 'bad', count: 1 },
        null,
        { score: 7, count: '1' },
      ],
      top_genres: [
        {
          genre_id: 'gen-1',
          slug: 'mpb',
          name: 'MPB',
          album_count: '3',
          avg_score: '8.7',
        },
        {
          genre_id: 'gen-bad',
          slug: 'rock',
          // missing name
          album_count: 1,
          avg_score: 7,
        },
        'not-an-object',
      ],
      top_match: {
        user_id: 'user-2',
        username: 'bia',
        display_name: 'Bia',
        avatar_url: null,
        avatar_color: '',
        final_match: '82.4',
        common_count: 5,
        shared_in_period: '3',
      },
    };

    const invalidTopMatchRow = {
      ...validRow,
      top_match: {
        user_id: 'user-2',
        username: 'bia',
        // missing display_name
        final_match: 82.4,
        common_count: 5,
        shared_in_period: 3,
      },
    };

    let callIndex = 0;
    const rpc = async () => {
      const row = callIndex === 0 ? validRow : invalidTopMatchRow;
      callIndex += 1;
      return { data: [row], error: null };
    };

    const supabase = { rpc } as unknown as SupabaseClient<Database>;
    const first = await getPersonalRetrospective(supabase, 'ano');
    expect(first).not.toBeNull();
    expect(first?.averageScore).toBe(8.5);
    expect(first?.bestAlbum).toEqual({
      albumId: 'alb-1',
      title: 'Clube da Esquina',
      artist: 'Milton Nascimento',
      year: 1972,
      coverUrl: 'https://img.example/1.jpg',
      score: 9.5,
      ratingCount: 4,
    });
    expect(first?.worstAlbum).toBeNull();
    expect(first?.distribution.totalCount).toBe(3);
    expect(first?.topGenres).toEqual([
      {
        genreId: 'gen-1',
        slug: 'mpb',
        name: 'MPB',
        albumCount: 3,
        avgScore: 8.7,
      },
    ]);
    expect(first?.topMatch).toEqual({
      userId: 'user-2',
      username: 'bia',
      displayName: 'Bia',
      avatarUrl: null,
      avatarColor: '#B9A6FF',
      finalMatch: 82.4,
      commonCount: 5,
      sharedInPeriod: 3,
    });

    const second = await getPersonalRetrospective(supabase, 'ano');
    expect(second?.topMatch).toBeNull();
  });

  it('parses group retrospective active member, round results, and polemica', async () => {
    const validRow = {
      normalized_period: 'mes',
      period_start: '2026-11-01T03:00:00Z',
      period_end: '2026-12-01T03:00:00Z',
      review_count: 5,
      average_score: '8.2',
      best_album: null,
      worst_album: null,
      score_distribution: [],
      top_genres: [],
      most_active_member: {
        user_id: 'user-1',
        username: 'caio',
        display_name: 'Caio',
        avatar_url: 'https://img.example/avatar.jpg',
        avatar_color: '#FFAA00',
        review_count: '5',
        avg_score: '8.2',
      },
      round_results: [
        {
          round_id: 'round-1',
          number: 1,
          album_id: 'alb-1',
          title: 'Transa',
          artist: 'Caetano Veloso',
          cover_url: null,
          picker_display_name: 'Caio',
          closes_at: '2026-11-15T03:00:00Z',
          average_score: '9.1',
          rating_count: 4,
        },
        {
          round_id: 'round-bad',
          number: 'bad-number',
          album_id: 'alb-2',
          title: 'Broken',
          artist: 'Nobody',
          closes_at: '2026-11-16T03:00:00Z',
          rating_count: 2,
        },
      ],
      polemica: {
        album_id: 'alb-9',
        album_title: 'Tropicália',
        album_artist: 'Vários',
        album_year: 1968,
        album_cover_url: 'https://img.example/trop.jpg',
        rating_count: 4,
        stddev: '2.1',
        mean_score: '7.5',
        min_score: 4,
        max_score: 10,
        spread: 6,
        min_user_id: 'u-min',
        min_username: 'ana',
        min_display_name: 'Ana',
        max_user_id: 'u-max',
        max_username: 'leo',
        max_display_name: 'Leo',
      },
    };

    const invalidNestedRow = {
      ...validRow,
      most_active_member: {
        user_id: 'user-1',
        username: 'caio',
        // missing display_name
        review_count: 5,
        avg_score: 8.2,
      },
      polemica: {
        ...validRow.polemica,
        max_display_name: '   ', // blank required field
      },
    };

    let callIndex = 0;
    const rpc = async () => {
      const row = callIndex === 0 ? validRow : invalidNestedRow;
      callIndex += 1;
      return { data: [row], error: null };
    };

    const supabase = { rpc } as unknown as SupabaseClient<Database>;
    const first = await getGroupRetrospective(supabase, GROUP_ID, 'mes');
    expect(first).not.toBeNull();
    expect(first?.mostActiveMember).toEqual({
      userId: 'user-1',
      username: 'caio',
      displayName: 'Caio',
      avatarUrl: 'https://img.example/avatar.jpg',
      avatarColor: '#FFAA00',
      reviewCount: 5,
      avgScore: 8.2,
    });
    expect(first?.roundResults).toEqual([
      {
        roundId: 'round-1',
        number: 1,
        albumId: 'alb-1',
        title: 'Transa',
        artist: 'Caetano Veloso',
        coverUrl: null,
        pickerDisplayName: 'Caio',
        closesAt: '2026-11-15T03:00:00Z',
        averageScore: 9.1,
        ratingCount: 4,
      },
    ]);
    expect(first?.polemica).toEqual({
      albumId: 'alb-9',
      albumTitle: 'Tropicália',
      albumArtist: 'Vários',
      albumYear: 1968,
      albumCoverUrl: 'https://img.example/trop.jpg',
      ratingCount: 4,
      stdDev: 2.1,
      meanScore: 7.5,
      minScore: 4,
      maxScore: 10,
      spread: 6,
      minRater: {
        userId: 'u-min',
        username: 'ana',
        displayName: 'Ana',
      },
      maxRater: {
        userId: 'u-max',
        username: 'leo',
        displayName: 'Leo',
      },
    });

    const second = await getGroupRetrospective(supabase, GROUP_ID, 'mes');
    expect(second?.mostActiveMember).toBeNull();
    expect(second?.polemica).toBeNull();
  });
});
