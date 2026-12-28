import { describe, expect, it } from 'vitest';
import type { AlbumPageData, AlbumReviewItem, TrackRow } from '@/lib/data/albums';
import type { ViewerGroupAlbumOption } from '@/lib/data/groups';
import type { OpenAlbumRoundLink } from '@/lib/data/rounds';
import { emptyReactionSummaries } from '@/lib/domain/social';
import {
  buildAlbumView,
  resolveAlbumComparison,
  resolveTrackHighlight,
  type AlbumViewExtras,
} from './album-view';

const ALBUM_ID = '00000000-0000-4000-8000-000000000001';
const VIEWER_ID = '00000000-0000-4000-8000-000000000010';
const MEMBER_A_ID = '00000000-0000-4000-8000-000000000020';
const MEMBER_B_ID = '00000000-0000-4000-8000-000000000030';
const STRANGER_ID = '00000000-0000-4000-8000-000000000040';
const GROUP_A_ID = '00000000-0000-4000-8000-000000000101';
const GROUP_B_ID = '00000000-0000-4000-8000-000000000102';
const GROUP_C_ID = '00000000-0000-4000-8000-000000000103';
const TRACK_1_ID = '00000000-0000-4000-8000-000000000201';
const TRACK_2_ID = '00000000-0000-4000-8000-000000000202';
const OTHER_TRACK_ID = '00000000-0000-4000-8000-000000000999';

function makeTrack(overrides: Partial<TrackRow> = {}): TrackRow {
  return {
    id: TRACK_1_ID,
    album_id: ALBUM_ID,
    deezer_id: null,
    disc_number: 1,
    position: 1,
    title: 'Track One',
    duration_s: 210,
    ...overrides,
  };
}

function makeReview(overrides: Partial<AlbumReviewItem> = {}): AlbumReviewItem {
  const userId = overrides.userId ?? MEMBER_A_ID;
  return {
    id: `review-${userId}`,
    userId,
    albumId: ALBUM_ID,
    score: 8.5,
    body: 'Ótimo disco.',
    favoriteTrackId: null,
    favoriteTrackTitle: null,
    tags: [],
    createdAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
    author: {
      id: userId,
      username: `user_${userId.slice(-2)}`,
      displayName: `User ${userId.slice(-2)}`,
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
    genres: overrides.genres ?? [
      { id: 'g1', slug: 'mpb', name: 'MPB', source: 'lastfm', weight: 10 },
    ],
    stats: overrides.stats ?? { reviewCount: 1, averageScore: 8.5 },
    viewerReview: overrides.viewerReview ?? null,
    otherReviews: overrides.otherReviews ?? [],
    inQueue: overrides.inQueue ?? false,
    pinnedPosition: overrides.pinnedPosition ?? null,
    topAlbumsCount: overrides.topAlbumsCount ?? 0,
    pinnedTrackIds: overrides.pinnedTrackIds ?? [],
  };
}

function makeGroup(overrides: Partial<ViewerGroupAlbumOption> = {}): ViewerGroupAlbumOption {
  return {
    id: GROUP_A_ID,
    name: 'Grupo Alpha',
    viewerRole: 'member',
    memberCount: 3,
    memberIds: [VIEWER_ID, MEMBER_A_ID, MEMBER_B_ID],
    members: [],
    hasAlbum: true,
    ...overrides,
  };
}

function makeOpenRound(overrides: Partial<OpenAlbumRoundLink> = {}): OpenAlbumRoundLink {
  return {
    roundId: 'round-1',
    groupId: GROUP_A_ID,
    groupName: 'Grupo Alpha',
    roundNumber: 4,
    closesAt: '2026-12-30T12:00:00.000Z',
    ...overrides,
  };
}

function emptyExtras(overrides: Partial<AlbumViewExtras> = {}): AlbumViewExtras {
  return {
    groupSocialByReviewId: {},
    resolvedMentions: { users: {}, albums: {}, deezerAlbums: {} },
    artistDeezerId: 555,
    ...overrides,
  };
}

describe('resolveAlbumComparison', () => {
  it('orders comparison groups: album groups first, then by name (accent-aware in pt-BR)', () => {
    const groups = [
      makeGroup({
        id: GROUP_A_ID,
        name: 'Clube',
        hasAlbum: false,
        memberIds: [VIEWER_ID, MEMBER_A_ID],
      }),
      makeGroup({ id: GROUP_B_ID, name: 'Ébano', hasAlbum: true }),
      makeGroup({ id: GROUP_C_ID, name: 'Bossa', hasAlbum: true }),
      makeGroup({
        id: '00000000-0000-4000-8000-000000000104',
        name: 'Áudio',
        hasAlbum: false,
        memberIds: [VIEWER_ID, MEMBER_A_ID],
      }),
    ];

    const pageData = makePageData({
      otherReviews: [makeReview({ userId: MEMBER_A_ID })],
    });

    const result = resolveAlbumComparison({
      pageData,
      viewerGroups: groups,
      openRounds: [],
      requestedGroupId: '',
      locale: 'pt-BR',
    });

    expect(result.comparisonGroups.map((g) => g.name)).toEqual([
      'Bossa',
      'Ébano',
      'Áudio',
      'Clube',
    ]);
    expect(result.selectedGroup?.name).toBe('Bossa');
  });

  it('excludes groups without album and without member reviews', () => {
    const groups = [
      makeGroup({
        id: GROUP_A_ID,
        name: 'Sem disco nem nota',
        hasAlbum: false,
        memberIds: [VIEWER_ID, MEMBER_A_ID],
      }),
      makeGroup({
        id: GROUP_B_ID,
        name: 'Com nota de membro',
        hasAlbum: false,
        memberIds: [VIEWER_ID, MEMBER_B_ID],
      }),
    ];

    const pageData = makePageData({
      otherReviews: [makeReview({ userId: MEMBER_B_ID })],
    });

    const result = resolveAlbumComparison({
      pageData,
      viewerGroups: groups,
      openRounds: [],
      requestedGroupId: '',
      locale: 'pt-BR',
    });

    expect(result.comparisonGroups.map((g) => g.id)).toEqual([GROUP_B_ID]);
  });

  it('falls back to first group when ?grupo= is unknown', () => {
    const groups = [
      makeGroup({ id: GROUP_A_ID, name: 'Alpha', hasAlbum: true }),
      makeGroup({ id: GROUP_B_ID, name: 'Beta', hasAlbum: true }),
    ];

    const result = resolveAlbumComparison({
      pageData: makePageData(),
      viewerGroups: groups,
      openRounds: [],
      requestedGroupId: 'not-in-list',
      locale: 'pt-BR',
    });

    expect(result.selectedGroup?.id).toBe(GROUP_A_ID);
  });

  it('blind when open round and viewer has no review, even with visible member ratings', () => {
    const memberReview = makeReview({ id: 'rev-a', userId: MEMBER_A_ID, score: 9 });
    const pageData = makePageData({
      viewerReview: null,
      otherReviews: [memberReview],
    });
    const groups = [makeGroup({ id: GROUP_A_ID, memberIds: [VIEWER_ID, MEMBER_A_ID] })];
    const openRounds = [makeOpenRound({ groupId: GROUP_A_ID })];

    const comparison = resolveAlbumComparison({
      pageData,
      viewerGroups: groups,
      openRounds,
      requestedGroupId: GROUP_A_ID,
      locale: 'pt-BR',
    });

    expect(comparison.isSelectedGroupBlind).toBe(true);
    expect(comparison.showGroupSection).toBe(false);

    const view = buildAlbumView({
      pageData,
      viewerGroups: groups,
      openRounds,
      comparison,
      highlight: { highlightTrackId: null, deezerIdBackfill: null },
      extras: emptyExtras(),
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
    });

    expect(view.groupRows).toEqual([]);
    expect(view.otherRows.map((row) => row.reviewId)).toEqual(['rev-a']);
  });

  it('not blind once viewer reviewed', () => {
    const viewerReview = makeReview({ id: 'rev-v', userId: VIEWER_ID, score: 8 });
    const memberReview = makeReview({ id: 'rev-a', userId: MEMBER_A_ID, score: 9 });
    const pageData = makePageData({
      viewerReview,
      otherReviews: [memberReview],
    });
    const groups = [makeGroup({ id: GROUP_A_ID, memberIds: [VIEWER_ID, MEMBER_A_ID] })];
    const openRounds = [makeOpenRound({ groupId: GROUP_A_ID })];

    const comparison = resolveAlbumComparison({
      pageData,
      viewerGroups: groups,
      openRounds,
      requestedGroupId: GROUP_A_ID,
      locale: 'pt-BR',
    });

    expect(comparison.isSelectedGroupBlind).toBe(false);
    expect(comparison.showGroupSection).toBe(true);
  });
});

describe('buildAlbumView', () => {
  it('group rows normalize comparison items with mine/contraponto tone and social fallback', () => {
    const viewerReview = makeReview({ id: 'rev-v', userId: VIEWER_ID, score: 8 });
    const memberReview = makeReview({ id: 'rev-a', userId: MEMBER_A_ID, score: 9 });
    const pageData = makePageData({
      viewerReview,
      otherReviews: [memberReview],
    });
    const groups = [makeGroup({ id: GROUP_A_ID, memberIds: [VIEWER_ID, MEMBER_A_ID] })];
    const comparison = resolveAlbumComparison({
      pageData,
      viewerGroups: groups,
      openRounds: [],
      requestedGroupId: GROUP_A_ID,
      locale: 'pt-BR',
    });

    const customSocial = {
      reactions: emptyReactionSummaries(),
      comments: [
        {
          id: 'c1',
          body: 'Boa!',
          createdAt: '2026-12-21T10:00:00.000Z',
          editedAt: null,
          author: {
            id: MEMBER_A_ID,
            username: 'member_a',
            displayName: 'Member A',
            avatarUrl: null,
            avatarColor: '#c8a86b',
          },
        },
      ],
    };

    const view = buildAlbumView({
      pageData,
      viewerGroups: groups,
      openRounds: [],
      comparison,
      highlight: { highlightTrackId: null, deezerIdBackfill: null },
      extras: emptyExtras({ groupSocialByReviewId: { 'rev-a': customSocial } }),
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
    });

    expect(view.groupRows).toHaveLength(2);
    const memberRow = view.groupRows.find((r) => r.reviewId === 'rev-a')!;
    const viewerRow = view.groupRows.find((r) => r.reviewId === 'rev-v')!;

    expect(memberRow.tone).toBe('contraponto');
    expect(memberRow.isViewer).toBe(false);
    expect(memberRow.social).toEqual(customSocial);

    expect(viewerRow.tone).toBe('mine');
    expect(viewerRow.isViewer).toBe(true);
    expect(viewerRow.social).toEqual({
      reactions: emptyReactionSummaries(),
      comments: [],
    });
  });

  it('other rows exclude group members only when group section shows', () => {
    const viewerReview = makeReview({ id: 'rev-v', userId: VIEWER_ID, score: 8 });
    const memberReview = makeReview({ id: 'rev-a', userId: MEMBER_A_ID, score: 9 });
    const strangerReview = makeReview({ id: 'rev-s', userId: STRANGER_ID, score: 7 });
    const pageData = makePageData({
      viewerReview,
      otherReviews: [memberReview, strangerReview],
    });

    // Case 1: group section shows -> excludes memberReview and viewerReview (which is not in otherReviews)
    const groups = [makeGroup({ id: GROUP_A_ID, memberIds: [VIEWER_ID, MEMBER_A_ID] })];
    const comparisonShown = resolveAlbumComparison({
      pageData,
      viewerGroups: groups,
      openRounds: [],
      requestedGroupId: GROUP_A_ID,
      locale: 'pt-BR',
    });
    const viewShown = buildAlbumView({
      pageData,
      viewerGroups: groups,
      openRounds: [],
      comparison: comparisonShown,
      highlight: { highlightTrackId: null, deezerIdBackfill: null },
      extras: emptyExtras(),
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
    });
    expect(viewShown.otherRows.map((r) => r.reviewId)).toEqual(['rev-s']);
    expect(viewShown.otherRows[0]).toMatchObject({ tone: 'other', social: null, isViewer: false });

    // Case 2: no group section -> [viewerReview, ...otherReviews]
    const comparisonEmpty = resolveAlbumComparison({
      pageData,
      viewerGroups: [],
      openRounds: [],
      requestedGroupId: '',
      locale: 'pt-BR',
    });
    const viewNoGroup = buildAlbumView({
      pageData,
      viewerGroups: [],
      openRounds: [],
      comparison: comparisonEmpty,
      highlight: { highlightTrackId: null, deezerIdBackfill: null },
      extras: emptyExtras(),
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
    });
    expect(viewNoGroup.otherRows.map((r) => r.reviewId)).toEqual(['rev-v', 'rev-a', 'rev-s']);
    expect(viewNoGroup.otherRows[0]).toMatchObject({ tone: 'mine', social: null, isViewer: true });
    expect(viewNoGroup.otherRows[1]).toMatchObject({
      tone: 'other',
      social: null,
      isViewer: false,
    });
  });

  it('missing group score hint only when incomplete, enough members and missing > 0', () => {
    const memberReview = makeReview({ id: 'rev-a', userId: MEMBER_A_ID, score: 9 });
    const viewerReview = makeReview({ id: 'rev-v', userId: VIEWER_ID, score: 8 });

    // Incomplete with 3 members, 1 review -> missing = 2 -> shows hint
    const group3 = makeGroup({
      id: GROUP_A_ID,
      memberCount: 3,
      memberIds: [VIEWER_ID, MEMBER_A_ID, MEMBER_B_ID],
    });
    const pageIncomplete = makePageData({ viewerReview: null, otherReviews: [memberReview] });
    const compIncomplete = resolveAlbumComparison({
      pageData: pageIncomplete,
      viewerGroups: [group3],
      openRounds: [],
      requestedGroupId: GROUP_A_ID,
      locale: 'pt-BR',
    });
    const viewIncomplete = buildAlbumView({
      pageData: pageIncomplete,
      viewerGroups: [group3],
      openRounds: [],
      comparison: compIncomplete,
      highlight: { highlightTrackId: null, deezerIdBackfill: null },
      extras: emptyExtras(),
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
    });
    expect(viewIncomplete.groupScoreSummary).toBeNull();
    expect(viewIncomplete.missingGroupScoreHint).not.toBeNull();

    // Complete with 2 members, 2 reviews -> no hint
    const group2 = makeGroup({
      id: GROUP_A_ID,
      memberCount: 2,
      memberIds: [VIEWER_ID, MEMBER_A_ID],
    });
    const pageComplete = makePageData({ viewerReview, otherReviews: [memberReview] });
    const compComplete = resolveAlbumComparison({
      pageData: pageComplete,
      viewerGroups: [group2],
      openRounds: [],
      requestedGroupId: GROUP_A_ID,
      locale: 'pt-BR',
    });
    const viewComplete = buildAlbumView({
      pageData: pageComplete,
      viewerGroups: [group2],
      openRounds: [],
      comparison: compComplete,
      highlight: { highlightTrackId: null, deezerIdBackfill: null },
      extras: emptyExtras(),
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
    });
    expect(viewComplete.groupScoreSummary).not.toBeNull();
    expect(viewComplete.missingGroupScoreHint).toBeNull();

    // Solo group (1 member, < MIN_GROUP_SCORE_MEMBERS) -> no hint
    const group1 = makeGroup({
      id: GROUP_A_ID,
      memberCount: 1,
      memberIds: [VIEWER_ID],
    });
    const pageSolo = makePageData({ viewerReview: null, otherReviews: [] });
    const compSolo = resolveAlbumComparison({
      pageData: pageSolo,
      viewerGroups: [group1],
      openRounds: [],
      requestedGroupId: GROUP_A_ID,
      locale: 'pt-BR',
    });
    const viewSolo = buildAlbumView({
      pageData: pageSolo,
      viewerGroups: [group1],
      openRounds: [],
      comparison: compSolo,
      highlight: { highlightTrackId: null, deezerIdBackfill: null },
      extras: emptyExtras(),
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
    });
    expect(viewSolo.missingGroupScoreHint).toBeNull();
  });

  it('headerMetaLine joins year, track count and primary genre, skipping nulls', () => {
    const pageFull = makePageData({
      tracks: [makeTrack({ id: TRACK_1_ID }), makeTrack({ id: TRACK_2_ID, position: 2 })],
      genres: [{ id: 'g1', slug: 'mpb', name: 'MPB', source: 'lastfm', weight: 10 }],
    });
    const comp = resolveAlbumComparison({
      pageData: pageFull,
      viewerGroups: [],
      openRounds: [],
      requestedGroupId: '',
      locale: 'pt-BR',
    });
    const viewFull = buildAlbumView({
      pageData: pageFull,
      viewerGroups: [],
      openRounds: [],
      comparison: comp,
      highlight: { highlightTrackId: null, deezerIdBackfill: null },
      extras: emptyExtras(),
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
    });
    expect(viewFull.headerMetaLine).toBe('1972 · 2 faixas · MPB');

    const pageSparse = makePageData({
      album: {
        id: ALBUM_ID,
        deezer_id: 1,
        deezer_artist_id: null,
        title: 'Sem Ano',
        artist: 'Artista',
        year: null,
        original_year: null,
        musicbrainz_release_group_id: null,
        musicbrainz_checked_at: null,
        cover_url: null,
        track_count: 1,
        deezer_url: null,
        created_at: '2026-12-01T00:00:00.000Z',
      },
      tracks: [],
      genres: [],
    });
    const viewSparse = buildAlbumView({
      pageData: pageSparse,
      viewerGroups: [],
      openRounds: [],
      comparison: comp,
      highlight: { highlightTrackId: null, deezerIdBackfill: null },
      extras: emptyExtras(),
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
    });
    expect(viewSparse.headerMetaLine).toBe('1 faixa');
  });

  it('gate uses group raters when group section has ratings, else other reviews', () => {
    const memberReview = makeReview({
      id: 'rev-a',
      userId: MEMBER_A_ID,
      author: {
        id: MEMBER_A_ID,
        username: 'alice',
        displayName: 'Alice',
        avatarUrl: null,
        avatarColor: '#111111',
      },
    });
    const strangerReview = makeReview({
      id: 'rev-s',
      userId: STRANGER_ID,
      author: {
        id: STRANGER_ID,
        username: 'bob',
        displayName: 'Bob',
        avatarUrl: null,
        avatarColor: '#222222',
      },
    });

    const pageData = makePageData({
      viewerReview: null,
      otherReviews: [memberReview, strangerReview],
      stats: { reviewCount: 5, averageScore: 8.2 },
    });

    const groups = [makeGroup({ id: GROUP_A_ID, memberIds: [VIEWER_ID, MEMBER_A_ID] })];
    const compWithGroup = resolveAlbumComparison({
      pageData,
      viewerGroups: groups,
      openRounds: [],
      requestedGroupId: GROUP_A_ID,
      locale: 'pt-BR',
    });
    const viewWithGroup = buildAlbumView({
      pageData,
      viewerGroups: groups,
      openRounds: [],
      comparison: compWithGroup,
      highlight: { highlightTrackId: null, deezerIdBackfill: null },
      extras: emptyExtras(),
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
    });
    expect(viewWithGroup.gateRaters.map((r) => r.id)).toEqual([MEMBER_A_ID]);
    expect(viewWithGroup.gateRatedCount).toBe(1);

    const compNoGroup = resolveAlbumComparison({
      pageData,
      viewerGroups: [],
      openRounds: [],
      requestedGroupId: '',
      locale: 'pt-BR',
    });
    const viewNoGroup = buildAlbumView({
      pageData,
      viewerGroups: [],
      openRounds: [],
      comparison: compNoGroup,
      highlight: { highlightTrackId: null, deezerIdBackfill: null },
      extras: emptyExtras(),
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
    });
    expect(viewNoGroup.gateRaters.map((r) => r.id)).toEqual([MEMBER_A_ID, STRANGER_ID]);
    expect(viewNoGroup.gateRatedCount).toBe(5);
  });
});

describe('resolveTrackHighlight', () => {
  it('returns matching track uuid without backfill', () => {
    const tracks = [makeTrack({ id: TRACK_1_ID, deezer_id: null, title: 'Faixa 1' })];
    expect(resolveTrackHighlight(tracks, { faixa: TRACK_1_ID, t: '', d: '' })).toEqual({
      highlightTrackId: TRACK_1_ID,
      deezerIdBackfill: null,
    });
  });

  it('returns null highlight and null backfill when uuid belongs to another album or hint does not match', () => {
    const tracks = [makeTrack({ id: TRACK_1_ID, deezer_id: null, title: 'Faixa 1' })];
    expect(resolveTrackHighlight(tracks, { faixa: OTHER_TRACK_ID, t: '', d: '' })).toEqual({
      highlightTrackId: null,
      deezerIdBackfill: null,
    });
    expect(resolveTrackHighlight(tracks, { faixa: '99999', t: 'Inexistente', d: '180' })).toEqual({
      highlightTrackId: null,
      deezerIdBackfill: null,
    });
  });

  it('schedules backfill when hint matches a track with deezer_id === null and deezerTrackId is present', () => {
    const tracks = [makeTrack({ id: TRACK_1_ID, deezer_id: null, title: 'Cais', duration_s: 165 })];
    expect(resolveTrackHighlight(tracks, { faixa: '777888', t: 'Cais', d: '165' })).toEqual({
      highlightTrackId: TRACK_1_ID,
      deezerIdBackfill: { trackId: TRACK_1_ID, deezerTrackId: 777888 },
    });
  });

  it('highlights without backfill when matched track already has deezer_id', () => {
    const tracks = [
      makeTrack({ id: TRACK_1_ID, deezer_id: 777888, title: 'Cais', duration_s: 165 }),
    ];
    expect(resolveTrackHighlight(tracks, { faixa: '777888', t: 'Cais', d: '165' })).toEqual({
      highlightTrackId: TRACK_1_ID,
      deezerIdBackfill: null,
    });
  });
});
