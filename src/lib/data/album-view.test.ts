import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AlbumPageData, AlbumReviewItem, TrackRow } from '@/lib/data/albums';
import type { ViewerGroupAlbumOption } from '@/lib/data/groups';
import type { OpenAlbumRoundLink } from '@/lib/data/rounds';
import type { Database } from '@/lib/supabase/database.types';

const {
  afterMock,
  getAlbumPageDataMock,
  backfillAlbumDeezerArtistIdsMock,
  getViewerGroupsForAlbumMock,
  getOpenRoundsForAlbumMock,
  getGroupReviewsSocialMock,
  resolveReviewMentionsForBodiesMock,
  fetchDeezerAlbumSummaryMock,
  fetchDeezerAlbumWithTracksMock,
  createCatalogAdminClientMock,
} = vi.hoisted(() => ({
  afterMock: vi.fn<(cb: () => unknown) => void>(),
  getAlbumPageDataMock: vi.fn(),
  backfillAlbumDeezerArtistIdsMock: vi.fn(),
  getViewerGroupsForAlbumMock: vi.fn(),
  getOpenRoundsForAlbumMock: vi.fn(),
  getGroupReviewsSocialMock: vi.fn(),
  resolveReviewMentionsForBodiesMock: vi.fn(),
  fetchDeezerAlbumSummaryMock: vi.fn(),
  fetchDeezerAlbumWithTracksMock: vi.fn(),
  createCatalogAdminClientMock: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>();
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T): T => fn,
  };
});
vi.mock('next/server', () => ({ after: afterMock }));
vi.mock('@/lib/data/albums', () => ({
  getAlbumPageData: getAlbumPageDataMock,
  backfillAlbumDeezerArtistIds: backfillAlbumDeezerArtistIdsMock,
}));
vi.mock('@/lib/data/groups', () => ({
  getViewerGroupsForAlbum: getViewerGroupsForAlbumMock,
}));
vi.mock('@/lib/data/rounds', () => ({
  getOpenRoundsForAlbum: getOpenRoundsForAlbumMock,
}));
vi.mock('@/lib/data/social', () => ({
  getGroupReviewsSocial: getGroupReviewsSocialMock,
}));
vi.mock('@/lib/data/mentions', () => ({
  resolveReviewMentionsForBodies: resolveReviewMentionsForBodiesMock,
}));
vi.mock('@/lib/catalog/deezer', () => ({
  fetchDeezerAlbumSummary: fetchDeezerAlbumSummaryMock,
  fetchDeezerAlbumWithTracks: fetchDeezerAlbumWithTracksMock,
}));
vi.mock('@/lib/supabase/admin', () => ({
  createCatalogAdminClient: createCatalogAdminClientMock,
}));

import { getAlbumView } from './album-view';

const ALBUM_ID = '00000000-0000-4000-8000-000000000001';
const VIEWER_ID = '00000000-0000-4000-8000-000000000010';
const MEMBER_ID = '00000000-0000-4000-8000-000000000020';
const GROUP_ID = '00000000-0000-4000-8000-000000000101';
const TRACK_ID = '00000000-0000-4000-8000-000000000201';
const EMPTY_QUERY = { grupo: '', faixa: '', t: '', d: '' };
const SUPABASE_STUB = {} as SupabaseClient<Database>;

function makeTrack(overrides: Partial<TrackRow> = {}): TrackRow {
  return {
    id: TRACK_ID,
    album_id: ALBUM_ID,
    deezer_id: null,
    disc_number: 1,
    position: 1,
    title: 'Cais',
    duration_s: 165,
    ...overrides,
  };
}

function makeReview(overrides: Partial<AlbumReviewItem> = {}): AlbumReviewItem {
  const userId = overrides.userId ?? MEMBER_ID;
  return {
    id: overrides.id ?? `rev-${userId}`,
    userId,
    albumId: ALBUM_ID,
    score: 8.5,
    body: 'Excelente disco.',
    favoriteTrackId: null,
    favoriteTrackTitle: null,
    tags: [],
    createdAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
    author: {
      id: userId,
      username: 'member_a',
      displayName: 'Member A',
      avatarUrl: null,
      avatarColor: '#c8a86b',
    },
    ...overrides,
  };
}

function makePageData(overrides: Partial<AlbumPageData> = {}): AlbumPageData {
  return {
    album: {
      id: ALBUM_ID,
      deezer_id: 12345,
      deezer_artist_id: 555,
      title: 'Clube da Esquina',
      artist: 'Milton Nascimento',
      year: 1972,
      original_year: 1972,
      musicbrainz_release_group_id: null,
      musicbrainz_checked_at: null,
      cover_url: null,
      track_count: 21,
      deezer_url: 'https://www.deezer.com/album/12345',
      created_at: '2026-12-01T00:00:00.000Z',
      ...(overrides.album ?? {}),
    },
    tracks: overrides.tracks ?? [makeTrack()],
    trackRatings: overrides.trackRatings ?? {},
    genres: overrides.genres ?? [],
    stats: overrides.stats ?? { reviewCount: 0, averageScore: null },
    viewerReview: overrides.viewerReview ?? null,
    otherReviews: overrides.otherReviews ?? [],
    inQueue: false,
    pinnedPosition: null,
    topAlbumsCount: 0,
    pinnedTrackIds: [],
  };
}

function makeGroup(overrides: Partial<ViewerGroupAlbumOption> = {}): ViewerGroupAlbumOption {
  return {
    id: GROUP_ID,
    name: 'Grupo Alpha',
    viewerRole: 'member',
    memberCount: 2,
    memberIds: [VIEWER_ID, MEMBER_ID],
    members: [],
    hasAlbum: true,
    ...overrides,
  };
}

function makeOpenRound(overrides: Partial<OpenAlbumRoundLink> = {}): OpenAlbumRoundLink {
  return {
    roundId: 'round-1',
    groupId: GROUP_ID,
    groupName: 'Grupo Alpha',
    roundNumber: 3,
    closesAt: '2026-12-30T12:00:00.000Z',
    ...overrides,
  };
}

describe('getAlbumView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getViewerGroupsForAlbumMock.mockResolvedValue([]);
    getOpenRoundsForAlbumMock.mockResolvedValue([]);
    getGroupReviewsSocialMock.mockResolvedValue({});
    resolveReviewMentionsForBodiesMock.mockResolvedValue({
      users: {},
      albums: {},
      deezerAlbums: {},
    });
    backfillAlbumDeezerArtistIdsMock.mockResolvedValue(undefined);
    createCatalogAdminClientMock.mockReturnValue(null);
  });

  it('returns null when album not found', async () => {
    getAlbumPageDataMock.mockResolvedValue(null);

    const view = await getAlbumView(SUPABASE_STUB, ALBUM_ID, VIEWER_ID, 'pt-BR', EMPTY_QUERY);

    expect(view).toBeNull();
    expect(getGroupReviewsSocialMock).not.toHaveBeenCalled();
    expect(resolveReviewMentionsForBodiesMock).not.toHaveBeenCalled();
    expect(fetchDeezerAlbumSummaryMock).not.toHaveBeenCalled();
  });

  it('artist id from row skips Deezer', async () => {
    getAlbumPageDataMock.mockResolvedValue(
      makePageData({ album: { ...makePageData().album, deezer_artist_id: 987 } }),
    );

    const view = await getAlbumView(SUPABASE_STUB, ALBUM_ID, VIEWER_ID, 'pt-BR', EMPTY_QUERY);

    expect(view?.artistDeezerId).toBe(987);
    expect(fetchDeezerAlbumSummaryMock).not.toHaveBeenCalled();
    expect(afterMock).not.toHaveBeenCalled();
  });

  it('missing artist id reads Deezer and schedules backfill without awaiting it', async () => {
    getAlbumPageDataMock.mockResolvedValue(
      makePageData({
        album: { ...makePageData().album, deezer_id: 12345, deezer_artist_id: null },
      }),
    );
    fetchDeezerAlbumSummaryMock.mockResolvedValue({
      ok: true,
      data: { artistDeezerId: 4321 },
    });
    backfillAlbumDeezerArtistIdsMock.mockReturnValue(new Promise(() => {}));

    const view = await getAlbumView(SUPABASE_STUB, ALBUM_ID, VIEWER_ID, 'pt-BR', EMPTY_QUERY);

    expect(view?.artistDeezerId).toBe(4321);
    expect(fetchDeezerAlbumSummaryMock).toHaveBeenCalledWith(12345);
    expect(afterMock).toHaveBeenCalledTimes(1);

    const scheduledCb = afterMock.mock.calls[0]![0];
    scheduledCb();
    expect(backfillAlbumDeezerArtistIdsMock).toHaveBeenCalledWith([
      { albumId: ALBUM_ID, deezerArtistId: 4321 },
    ]);
  });

  it('deezer_id <= 0 or Deezer failure gives null artist and schedules nothing', async () => {
    getAlbumPageDataMock.mockResolvedValue(
      makePageData({ album: { ...makePageData().album, deezer_id: 0, deezer_artist_id: null } }),
    );

    const zeroView = await getAlbumView(SUPABASE_STUB, ALBUM_ID, VIEWER_ID, 'pt-BR', EMPTY_QUERY);
    expect(zeroView?.artistDeezerId).toBeNull();
    expect(fetchDeezerAlbumSummaryMock).not.toHaveBeenCalled();
    expect(afterMock).not.toHaveBeenCalled();

    getAlbumPageDataMock.mockResolvedValue(
      makePageData({ album: { ...makePageData().album, deezer_id: 999, deezer_artist_id: null } }),
    );
    fetchDeezerAlbumSummaryMock.mockRejectedValue(new Error('network error'));

    const errView = await getAlbumView(SUPABASE_STUB, ALBUM_ID, VIEWER_ID, 'pt-BR', EMPTY_QUERY);
    expect(errView?.artistDeezerId).toBeNull();
    expect(afterMock).not.toHaveBeenCalled();
  });

  function mockTrackUpdate() {
    const isMock = vi.fn().mockResolvedValue({ error: null });
    const eqMock = vi.fn().mockReturnValue({ is: isMock });
    const updateMock = vi.fn().mockReturnValue({ eq: eqMock });
    const fromMock = vi.fn().mockReturnValue({ update: updateMock });
    createCatalogAdminClientMock.mockReturnValue({ from: fromMock });
    return { fromMock, updateMock, eqMock, isMock };
  }

  function mockDeezerAlbumTracks(deezerIds: number[]) {
    fetchDeezerAlbumWithTracksMock.mockResolvedValue({
      ok: true,
      data: {
        deezerId: 12345,
        tracks: deezerIds.map((deezerId, i) => ({
          deezerId,
          discNumber: 1,
          position: i + 1,
          title: 'Faixa',
          durationS: 165,
        })),
      },
    });
  }

  const TRACK_HINT_QUERY = { grupo: '', faixa: '777888', t: 'Cais', d: '165' };

  it('track hint backfill skips the write when the Deezer album lacks that track', async () => {
    const { updateMock } = mockTrackUpdate();
    mockDeezerAlbumTracks([111, 222]);
    getAlbumPageDataMock.mockResolvedValue(
      makePageData({
        tracks: [makeTrack({ id: TRACK_ID, deezer_id: null, title: 'Cais', duration_s: 165 })],
      }),
    );

    await getAlbumView(SUPABASE_STUB, ALBUM_ID, VIEWER_ID, 'pt-BR', TRACK_HINT_QUERY);
    await afterMock.mock.calls[0]![0]();

    expect(fetchDeezerAlbumWithTracksMock).toHaveBeenCalledWith(12345);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('track hint backfill skips the write when Deezer fails', async () => {
    const { updateMock } = mockTrackUpdate();
    fetchDeezerAlbumWithTracksMock.mockResolvedValue({
      ok: false,
      reason: 'network',
      message: 'x',
    });
    getAlbumPageDataMock.mockResolvedValue(
      makePageData({
        tracks: [makeTrack({ id: TRACK_ID, deezer_id: null, title: 'Cais', duration_s: 165 })],
      }),
    );

    await getAlbumView(SUPABASE_STUB, ALBUM_ID, VIEWER_ID, 'pt-BR', TRACK_HINT_QUERY);
    await afterMock.mock.calls[0]![0]();

    expect(updateMock).not.toHaveBeenCalled();
  });

  it('falls back to a detached task when after() throws, without breaking the render', async () => {
    const { updateMock } = mockTrackUpdate();
    mockDeezerAlbumTracks([777888]);
    afterMock.mockImplementationOnce(() => {
      throw new Error('after() outside request scope');
    });
    getAlbumPageDataMock.mockResolvedValue(
      makePageData({
        tracks: [makeTrack({ id: TRACK_ID, deezer_id: null, title: 'Cais', duration_s: 165 })],
      }),
    );

    const view = await getAlbumView(SUPABASE_STUB, ALBUM_ID, VIEWER_ID, 'pt-BR', TRACK_HINT_QUERY);
    expect(view?.highlightTrackId).toBe(TRACK_ID);
    await vi.waitFor(() => expect(updateMock).toHaveBeenCalledWith({ deezer_id: 777888 }));
  });

  it('track hint backfill is scheduled, not awaited', async () => {
    mockDeezerAlbumTracks([777888]);
    const isMock = vi.fn().mockResolvedValue({ error: null });
    const eqMock = vi.fn().mockReturnValue({ is: isMock });
    const updateMock = vi.fn().mockReturnValue({ eq: eqMock });
    const fromMock = vi.fn().mockReturnValue({ update: updateMock });
    createCatalogAdminClientMock.mockReturnValue({ from: fromMock });

    getAlbumPageDataMock.mockResolvedValue(
      makePageData({
        tracks: [makeTrack({ id: TRACK_ID, deezer_id: null, title: 'Cais', duration_s: 165 })],
      }),
    );

    const view = await getAlbumView(SUPABASE_STUB, ALBUM_ID, VIEWER_ID, 'pt-BR', {
      grupo: '',
      faixa: '777888',
      t: 'Cais',
      d: '165',
    });

    expect(view?.highlightTrackId).toBe(TRACK_ID);
    expect(afterMock).toHaveBeenCalledTimes(1);
    expect(updateMock).not.toHaveBeenCalled();

    await afterMock.mock.calls[0]![0]();
    expect(fromMock).toHaveBeenCalledWith('tracks');
    expect(updateMock).toHaveBeenCalledWith({ deezer_id: 777888 });
    expect(eqMock).toHaveBeenCalledWith('id', TRACK_ID);
    expect(isMock).toHaveBeenCalledWith('deezer_id', null);
  });

  it('blind group skips social fetch even with visible member ratings', async () => {
    const memberReview = makeReview({
      id: '11111111-1111-4111-8111-111111111111',
      userId: MEMBER_ID,
    });
    getAlbumPageDataMock.mockResolvedValue(
      makePageData({
        viewerReview: null,
        otherReviews: [memberReview],
      }),
    );
    getViewerGroupsForAlbumMock.mockResolvedValue([makeGroup()]);
    getOpenRoundsForAlbumMock.mockResolvedValue([makeOpenRound()]);

    const view = await getAlbumView(SUPABASE_STUB, ALBUM_ID, VIEWER_ID, 'pt-BR', {
      grupo: GROUP_ID,
      faixa: '',
      t: '',
      d: '',
    });

    expect(view?.comparison.isSelectedGroupBlind).toBe(true);
    expect(view?.comparison.showGroupSection).toBe(false);
    expect(getGroupReviewsSocialMock).not.toHaveBeenCalled();
  });

  it('group social is fetched with comparison review ids', async () => {
    const rev1 = makeReview({
      id: '11111111-1111-4111-8111-111111111111',
      userId: MEMBER_ID,
      score: 9,
    });
    const rev2 = makeReview({
      id: '22222222-2222-4222-8222-222222222222',
      userId: VIEWER_ID,
      score: 8,
    });
    getAlbumPageDataMock.mockResolvedValue(
      makePageData({
        viewerReview: rev2,
        otherReviews: [rev1],
      }),
    );
    getViewerGroupsForAlbumMock.mockResolvedValue([makeGroup()]);
    getOpenRoundsForAlbumMock.mockResolvedValue([]);

    await getAlbumView(SUPABASE_STUB, ALBUM_ID, VIEWER_ID, 'pt-BR', {
      grupo: GROUP_ID,
      faixa: '',
      t: '',
      d: '',
    });

    expect(getGroupReviewsSocialMock).toHaveBeenCalledWith(
      SUPABASE_STUB,
      GROUP_ID,
      ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'],
      VIEWER_ID,
    );
  });
});
