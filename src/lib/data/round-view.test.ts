import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoundPageData } from '@/lib/data/rounds';
import { emptyReactionSummaries, type PolemicaData } from '@/lib/domain/social';
import type { Database } from '@/lib/supabase/database.types';

const getRoundPageData = vi.fn();
const getGroupReviewsSocial = vi.fn();
const getRoundPolemica = vi.fn();
const resolveReviewMentionsForBodies = vi.fn();
const getRoundSheetTracks = vi.fn();

// React `cache()` only memoizes inside a server render; this stand-in memoizes by argument
// identity so the tests can pin which arguments form the cache key.
const { cacheStores } = vi.hoisted(() => ({ cacheStores: [] as Map<string, unknown>[] }));

vi.mock('server-only', () => ({}));
vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>();
  const ids = new WeakMap<object, number>();
  let nextId = 0;
  const keyOf = (arg: unknown) => {
    if (typeof arg !== 'object' || arg === null) return JSON.stringify(arg);
    if (!ids.has(arg)) ids.set(arg, ++nextId);
    return `#${ids.get(arg)}`;
  };
  return {
    ...actual,
    cache: <A extends unknown[], R>(fn: (...args: A) => R) => {
      const store = new Map<string, R>();
      cacheStores.push(store as Map<string, unknown>);
      return (...args: A): R => {
        const key = args.map(keyOf).join('|');
        if (!store.has(key)) store.set(key, fn(...args));
        return store.get(key)!;
      };
    },
  };
});
vi.mock('@/lib/data/rounds', () => ({
  getRoundPageData: (...args: unknown[]) => getRoundPageData(...args),
}));
vi.mock('@/lib/data/social', () => ({
  getGroupReviewsSocial: (...args: unknown[]) => getGroupReviewsSocial(...args),
  getRoundPolemica: (...args: unknown[]) => getRoundPolemica(...args),
}));
vi.mock('@/lib/data/mentions', () => ({
  resolveReviewMentionsForBodies: (...args: unknown[]) => resolveReviewMentionsForBodies(...args),
}));
vi.mock('@/lib/data/albums', () => ({
  getRoundSheetTracks: (...args: unknown[]) => getRoundSheetTracks(...args),
}));

import { getRoundRailView, getRoundView } from './round-view';

const GROUP_ID = '11111111-1111-4111-8111-111111111111';
const ROUND_ID = '22222222-2222-4222-8222-222222222222';
const ALBUM_ID = '33333333-3333-4333-8333-333333333333';
const VIEWER_ID = '44444444-4444-4444-8444-444444444444';
const ANA_ID = '55555555-5555-4555-8555-555555555555';

const fakeSupabase = {} as unknown as SupabaseClient<Database>;

function makePageData(overrides: Partial<RoundPageData> = {}): RoundPageData {
  const base: RoundPageData = {
    group: {
      id: GROUP_ID,
      name: 'Vinil',
      roundsEnabled: true,
      roundDurationDays: 7,
      pickerTimeoutHours: 48,
    },
    viewerRole: 'member',
    round: {
      id: ROUND_ID,
      number: 2,
      state: 'open',
      album: {
        id: ALBUM_ID,
        title: 'Clube da Esquina',
        artist: 'Milton Nascimento',
        year: 1972,
        coverUrl: null,
        deezerUrl: null,
      },
      picker: {
        id: ANA_ID,
        username: 'ana',
        displayName: 'Ana',
        avatarUrl: null,
        avatarColor: '#111',
      },
      pickerRotationOrder: 1,
      pickerDeadline: '2026-12-25T12:00:00Z',
      opensAt: '2026-12-24T12:00:00Z',
      closesAt: '2026-12-31T12:00:00Z',
      allRatedAt: null,
      closedEarlyById: null,
      closedEarlyBy: null,
      createdAt: '2026-12-23T12:00:00Z',
    },
    progress: [
      {
        userId: ANA_ID,
        username: 'ana',
        displayName: 'Ana',
        avatarUrl: null,
        avatarColor: '#111',
        rotationOrder: 1,
        hasReviewed: true,
      },
      {
        userId: VIEWER_ID,
        username: 'viewer',
        displayName: 'Caio',
        avatarUrl: null,
        avatarColor: '#222',
        rotationOrder: 2,
        hasReviewed: true,
      },
    ],
    status: {
      state: 'open',
      isViewerPicker: false,
      pickWindowOpen: false,
      canRate: false,
      canSeeScores: true,
      canCloseEarly: false,
      missedDeadline: false,
      action: 'rated',
    },
    comparison: {
      groupId: GROUP_ID,
      ratings: [
        {
          reviewId: 'rev-1',
          userId: ANA_ID,
          username: 'ana',
          displayName: 'Ana',
          avatarUrl: null,
          avatarColor: '#111',
          score: 9,
          body: 'Ótimo @[Caio](user:44444444-4444-4444-8444-444444444444)',
          favoriteTrackTitle: null,
          tags: [],
          createdAt: '2026-12-25T10:00:00Z',
        },
        {
          reviewId: 'rev-2',
          userId: VIEWER_ID,
          username: 'viewer',
          displayName: 'Caio',
          avatarUrl: null,
          avatarColor: '#222',
          score: 4,
          body: null,
          favoriteTrackTitle: null,
          tags: [],
          createdAt: '2026-12-26T10:00:00Z',
        },
      ],
      mean: 6.5,
      stdDev: 2.5,
      ratingCount: 2,
      memberCount: 2,
    },
    groupScore: {
      score: 6.5,
      exactMean: 6.5,
      formatted: '6.5',
      stdDev: 2.5,
      isControversial: false,
      ratedCount: 2,
      memberCount: 2,
      missingCount: 0,
      isComplete: true,
    },
    favoriteTrack: null,
    tracks: [],
    trackGroupAverages: {},
    nextRound: null,
  };

  return {
    ...base,
    ...overrides,
    group: { ...base.group, ...(overrides.group ?? {}) },
    round: { ...base.round, ...(overrides.round ?? {}) },
    status: { ...base.status, ...(overrides.status ?? {}) },
  };
}

describe('getRoundView', () => {
  beforeEach(() => {
    for (const store of cacheStores) store.clear();
    getRoundPageData.mockReset();
    getGroupReviewsSocial.mockReset();
    getRoundPolemica.mockReset();
    resolveReviewMentionsForBodies.mockReset();
    getRoundSheetTracks.mockReset();
  });

  it('returns null when page data is null', async () => {
    getRoundPageData.mockResolvedValue(null);

    const view = await getRoundView(fakeSupabase, GROUP_ID, 2, VIEWER_ID, 'pt-BR', false);

    expect(view).toBeNull();
    expect(getGroupReviewsSocial).not.toHaveBeenCalled();
    expect(getRoundPolemica).not.toHaveBeenCalled();
    expect(resolveReviewMentionsForBodies).not.toHaveBeenCalled();
    expect(getRoundSheetTracks).not.toHaveBeenCalled();
  });

  it('blind round fetches sheet tracks only', async () => {
    const sheetTracks = { tracks: [], trackRatings: {} };
    getRoundSheetTracks.mockResolvedValue(sheetTracks);
    getRoundPageData.mockResolvedValue(
      makePageData({
        status: {
          state: 'open',
          isViewerPicker: false,
          pickWindowOpen: false,
          canRate: true,
          canSeeScores: false,
          canCloseEarly: false,
          missedDeadline: false,
          action: 'rate',
        },
        comparison: null,
        groupScore: null,
      }),
    );

    const view = await getRoundView(fakeSupabase, GROUP_ID, 2, VIEWER_ID, 'pt-BR', true);

    expect(view).not.toBeNull();
    expect(view?.shouldOpenRatingSheet).toBe(true);
    expect(view?.sheetTracks).toEqual(sheetTracks);
    expect(view?.reveal).toBeNull();
    expect(getRoundSheetTracks).toHaveBeenCalledTimes(1);
    expect(getRoundSheetTracks).toHaveBeenCalledWith(fakeSupabase, ALBUM_ID, VIEWER_ID);
    expect(getGroupReviewsSocial).not.toHaveBeenCalled();
    expect(getRoundPolemica).not.toHaveBeenCalled();
    expect(resolveReviewMentionsForBodies).not.toHaveBeenCalled();
  });

  it('blind round never loads social, polemica or mentions even with a comparison', async () => {
    getRoundSheetTracks.mockResolvedValue({ tracks: [], trackRatings: {} });
    const base = makePageData();
    getRoundPageData.mockResolvedValue(
      makePageData({ status: { ...base.status, canSeeScores: false, action: 'rate' } }),
    );

    const view = await getRoundView(fakeSupabase, GROUP_ID, 2, VIEWER_ID, 'pt-BR', false);

    expect(view?.reveal).toBeNull();
    expect(getGroupReviewsSocial).not.toHaveBeenCalled();
    expect(getRoundPolemica).not.toHaveBeenCalled();
    expect(resolveReviewMentionsForBodies).not.toHaveBeenCalled();
    expect(getRoundSheetTracks).toHaveBeenCalledTimes(1);
  });

  it('page and rail share one load regardless of locale and rating sheet flag', async () => {
    getGroupReviewsSocial.mockResolvedValue({});
    resolveReviewMentionsForBodies.mockResolvedValue({ users: {}, albums: {}, deezerAlbums: {} });
    getRoundPageData.mockResolvedValue(makePageData());

    await getRoundView(fakeSupabase, GROUP_ID, 2, VIEWER_ID, 'pt-BR', true);
    await getRoundView(fakeSupabase, GROUP_ID, 2, VIEWER_ID, 'en', false);
    expect(getRoundPageData).toHaveBeenCalledTimes(1);
    expect(getGroupReviewsSocial).toHaveBeenCalledTimes(1);

    await getRoundView(fakeSupabase, GROUP_ID, 2, ANA_ID, 'pt-BR', false);
    expect(getRoundPageData).toHaveBeenCalledTimes(2);
  });

  it('revealed open round skips polemica', async () => {
    const social = {
      'rev-1': { reactions: emptyReactionSummaries(), comments: [] },
    };
    const mentions = { users: {}, albums: {}, deezerAlbums: {} };
    getGroupReviewsSocial.mockResolvedValue(social);
    resolveReviewMentionsForBodies.mockResolvedValue(mentions);
    getRoundPageData.mockResolvedValue(makePageData());

    const view = await getRoundView(fakeSupabase, GROUP_ID, 2, VIEWER_ID, 'pt-BR', false);

    expect(view?.reveal).not.toBeNull();
    expect(view?.reveal?.roundPolemica).toBeNull();
    expect(getGroupReviewsSocial).toHaveBeenCalledWith(
      fakeSupabase,
      GROUP_ID,
      ['rev-1', 'rev-2'],
      VIEWER_ID,
    );
    expect(resolveReviewMentionsForBodies).toHaveBeenCalledWith(fakeSupabase, [
      'Ótimo @[Caio](user:44444444-4444-4444-8444-444444444444)',
      null,
    ]);
    expect(getRoundPolemica).not.toHaveBeenCalled();
    expect(getRoundSheetTracks).not.toHaveBeenCalled();
  });

  it('revealed closed round loads polemica', async () => {
    const polemica: PolemicaData = {
      albumId: ALBUM_ID,
      albumTitle: 'Clube da Esquina',
      albumArtist: 'Milton Nascimento',
      albumYear: 1972,
      albumCoverUrl: null,
      ratingCount: 3,
      stdDev: 2.1,
      meanScore: 7,
      minScore: 4,
      maxScore: 10,
      spread: 6,
      minRater: { userId: VIEWER_ID, username: 'viewer', displayName: 'Caio' },
      maxRater: { userId: ANA_ID, username: 'ana', displayName: 'Ana' },
    };
    getGroupReviewsSocial.mockResolvedValue({});
    resolveReviewMentionsForBodies.mockResolvedValue({ users: {}, albums: {}, deezerAlbums: {} });
    getRoundPolemica.mockResolvedValue(polemica);

    const base = makePageData();
    getRoundPageData.mockResolvedValue(
      makePageData({
        round: { ...base.round, state: 'closed' },
        status: { ...base.status, state: 'closed', action: 'reveal' },
      }),
    );

    const view = await getRoundView(fakeSupabase, GROUP_ID, 2, VIEWER_ID, 'pt-BR', false);

    expect(getRoundPolemica).toHaveBeenCalledTimes(1);
    expect(getRoundPolemica).toHaveBeenCalledWith(fakeSupabase, ROUND_ID);
    expect(view?.reveal?.roundPolemica).toEqual(polemica);
    expect(getRoundSheetTracks).not.toHaveBeenCalled();
  });

  it('revealed round with zero ratings loads no extras', async () => {
    const base = makePageData();
    getRoundPageData.mockResolvedValue(
      makePageData({
        round: { ...base.round, state: 'closed' },
        status: { ...base.status, state: 'closed', action: 'reveal' },
        comparison: {
          groupId: GROUP_ID,
          ratings: [],
          mean: null,
          stdDev: null,
          ratingCount: 0,
          memberCount: 2,
        },
      }),
    );

    const view = await getRoundView(fakeSupabase, GROUP_ID, 2, VIEWER_ID, 'pt-BR', false);

    expect(view).not.toBeNull();
    expect(view?.reveal).toBeNull();
    expect(getGroupReviewsSocial).not.toHaveBeenCalled();
    expect(getRoundPolemica).not.toHaveBeenCalled();
    expect(resolveReviewMentionsForBodies).not.toHaveBeenCalled();
    expect(getRoundSheetTracks).not.toHaveBeenCalled();
  });
});

describe('getRoundRailView', () => {
  beforeEach(() => {
    for (const store of cacheStores) store.clear();
    getRoundPageData.mockReset();
    getGroupReviewsSocial.mockReset();
    getRoundPolemica.mockReset();
    resolveReviewMentionsForBodies.mockReset();
    getRoundSheetTracks.mockReset();
  });

  it('loads the rail from round data only, even when the page extras fail', async () => {
    getRoundPageData.mockResolvedValue(
      makePageData({
        tracks: [
          {
            id: 'track-1',
            album_id: ALBUM_ID,
            deezer_id: 1001,
            disc_number: 1,
            position: 1,
            title: 'Tudo o Que Você Podia Ser',
            duration_s: 180,
          },
        ],
      }),
    );
    getGroupReviewsSocial.mockRejectedValue(new Error('social failed'));
    getRoundPolemica.mockRejectedValue(new Error('polemica failed'));
    resolveReviewMentionsForBodies.mockRejectedValue(new Error('mentions failed'));
    getRoundSheetTracks.mockRejectedValue(new Error('sheet tracks failed'));

    const rail = await getRoundRailView(fakeSupabase, GROUP_ID, 2, VIEWER_ID, 'pt-BR');

    expect(rail).not.toBeNull();
    expect(rail?.showPendingSection).toBe(true);
    expect(rail?.showTracksSection).toBe(true);
    expect(rail?.trackCount).toBe(1);
    expect(getRoundPageData).toHaveBeenCalledTimes(1);
    expect(getGroupReviewsSocial).not.toHaveBeenCalled();
    expect(getRoundPolemica).not.toHaveBeenCalled();
    expect(resolveReviewMentionsForBodies).not.toHaveBeenCalled();
    expect(getRoundSheetTracks).not.toHaveBeenCalled();
  });

  it('returns null when the round does not exist', async () => {
    getRoundPageData.mockResolvedValue(null);

    const rail = await getRoundRailView(fakeSupabase, GROUP_ID, 2, VIEWER_ID, 'pt-BR');

    expect(rail).toBeNull();
    expect(getGroupReviewsSocial).not.toHaveBeenCalled();
    expect(getRoundPolemica).not.toHaveBeenCalled();
    expect(resolveReviewMentionsForBodies).not.toHaveBeenCalled();
    expect(getRoundSheetTracks).not.toHaveBeenCalled();
  });
});
