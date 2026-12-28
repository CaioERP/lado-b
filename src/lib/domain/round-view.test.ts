import { describe, expect, it } from 'vitest';
import type { RoundSheetTracks, TrackRow } from '@/lib/data/albums';
import type { RoundPageData, RoundProgressMember } from '@/lib/data/rounds';
import { formatCloseRoundEarlyConfirmation, formatMissingMembersLabel } from '@/lib/domain/round';
import { emptyReactionSummaries, type PolemicaData } from '@/lib/domain/social';
import type { GroupFavoriteTrack } from '@/lib/domain/track-rating';
import {
  buildRoundCardData,
  buildRoundRailView,
  buildRoundView,
  EMPTY_ROUND_VIEW_EXTRAS,
} from './round-view';

const GROUP_ID = '11111111-1111-4111-8111-111111111111';
const ROUND_ID = '22222222-2222-4222-8222-222222222222';
const ALBUM_ID = '33333333-3333-4333-8333-333333333333';
const VIEWER_ID = '44444444-4444-4444-8444-444444444444';
const ANA_ID = '55555555-5555-4555-8555-555555555555';
const BETO_ID = '66666666-6666-4666-8666-666666666666';
const CARLA_ID = '77777777-7777-4777-8777-777777777777';

function makeTrack(id: string, discNumber: number, position: number, title: string): TrackRow {
  return {
    id,
    album_id: ALBUM_ID,
    deezer_id: 1000 + position,
    disc_number: discNumber,
    position,
    title,
    duration_s: 210,
  };
}

function makeMember(
  userId: string,
  username: string,
  displayName: string,
  rotationOrder: number,
  hasReviewed: boolean,
): RoundProgressMember {
  return {
    userId,
    username,
    displayName,
    avatarUrl: null,
    avatarColor: '#c45e3e',
    rotationOrder,
    hasReviewed,
  };
}

function makePolemica(ratingCount: number, stdDev: number): PolemicaData {
  return {
    albumId: ALBUM_ID,
    albumTitle: 'Clube da Esquina',
    albumArtist: 'Milton Nascimento',
    albumYear: 1972,
    albumCoverUrl: null,
    ratingCount,
    stdDev,
    meanScore: 7.5,
    minScore: 4,
    maxScore: 10,
    spread: 6,
    minRater: { userId: ANA_ID, username: 'ana', displayName: 'Ana' },
    maxRater: { userId: BETO_ID, username: 'beto', displayName: 'Beto' },
  };
}

function makeFavoriteTrack(): GroupFavoriteTrack {
  return {
    trackId: 'track-1',
    title: 'Tudo o Que Você Podia Ser',
    discNumber: 1,
    position: 1,
    averageScore: 9.5,
    ratingCount: 3,
  };
}

function makePageData(overrides: Partial<RoundPageData> = {}): RoundPageData {
  const defaultProgress: RoundProgressMember[] = [
    makeMember(ANA_ID, 'ana', 'Ana', 1, true),
    makeMember(VIEWER_ID, 'viewer', 'Caio', 2, true),
    makeMember(BETO_ID, 'beto', 'Beto', 3, false),
    makeMember(CARLA_ID, 'carla', 'Carla', 4, false),
  ];

  const defaultTracks: TrackRow[] = [
    makeTrack('track-1', 1, 1, 'Tudo o Que Você Podia Ser'),
    makeTrack('track-2', 1, 2, 'Cais'),
  ];

  const base: RoundPageData = {
    group: {
      id: GROUP_ID,
      name: 'Vinil de Sexta',
      roundsEnabled: true,
      roundDurationDays: 7,
      pickerTimeoutHours: 48,
    },
    viewerRole: 'member',
    round: {
      id: ROUND_ID,
      number: 3,
      state: 'open',
      album: {
        id: ALBUM_ID,
        title: 'Clube da Esquina',
        artist: 'Milton Nascimento',
        year: 1972,
        coverUrl: 'https://cdn.example/cover.jpg',
        deezerUrl: 'https://www.deezer.com/album/123',
      },
      picker: {
        id: ANA_ID,
        username: 'ana',
        displayName: 'Ana',
        avatarUrl: null,
        avatarColor: '#c45e3e',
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
    progress: defaultProgress,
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
          reviewId: 'rev-ana',
          userId: ANA_ID,
          username: 'ana',
          displayName: 'Ana',
          avatarUrl: null,
          avatarColor: '#111111',
          score: 9.5,
          body: 'Obra prima',
          favoriteTrackTitle: 'Cais',
          tags: ['Clássico'],
          createdAt: '2026-12-25T10:00:00Z',
        },
        {
          reviewId: 'rev-viewer',
          userId: VIEWER_ID,
          username: 'viewer',
          displayName: 'Caio',
          avatarUrl: null,
          avatarColor: '#222222',
          score: 8.5,
          body: null,
          favoriteTrackTitle: null,
          tags: [],
          createdAt: '2026-12-26T10:00:00Z',
        },
      ],
      mean: 9,
      stdDev: 0.5,
      ratingCount: 2,
      memberCount: 4,
    },
    groupScore: {
      score: null,
      exactMean: null,
      formatted: null,
      stdDev: 0.5,
      isControversial: false,
      ratedCount: 2,
      memberCount: 4,
      missingCount: 2,
      isComplete: false,
    },
    favoriteTrack: makeFavoriteTrack(),
    tracks: defaultTracks,
    trackGroupAverages: {
      'track-1': { averageScore: 9.5, ratingCount: 2 },
    },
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

describe('buildRoundView', () => {
  it('blind round exposes no scores', () => {
    const progress: RoundProgressMember[] = [
      makeMember(ANA_ID, 'ana', 'Ana', 1, true),
      makeMember(VIEWER_ID, 'viewer', 'Caio', 2, false),
      makeMember(BETO_ID, 'beto', 'Beto', 3, false),
      makeMember(CARLA_ID, 'carla', 'Carla', 4, true),
    ];
    const pending = progress.filter((member) => !member.hasReviewed);
    const sheetTracks: RoundSheetTracks = {
      tracks: [makeTrack('track-1', 1, 1, 'Tudo o Que Você Podia Ser')],
      trackRatings: {},
    };

    const data = makePageData({
      progress,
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
      favoriteTrack: null,
      trackGroupAverages: {},
    });

    const view = buildRoundView({
      data,
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
      extras: { ...EMPTY_ROUND_VIEW_EXTRAS, sheetTracks },
      ratingSheetRequested: false,
    });

    expect(view.reveal).toBeNull();
    expect(view.favoriteTrack).toBeNull();
    expect(view.sheetTracks).toEqual(sheetTracks);
    expect(view.blindMissingLabel).toBe(formatMissingMembersLabel(pending, VIEWER_ID, 'pt-BR'));
    expect(view.rail.discs.length).toBeGreaterThan(0);
    for (const disc of view.rail.discs) {
      for (const trackRow of disc.tracks) {
        expect(trackRow.groupAverage).toBeNull();
        expect(trackRow.isFavorite).toBe(false);
      }
    }
  });

  it('blind guard holds even if raw data leaks', () => {
    const data = makePageData({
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
      favoriteTrack: makeFavoriteTrack(),
      trackGroupAverages: {
        'track-1': { averageScore: 9.5, ratingCount: 3 },
      },
    });

    const view = buildRoundView({
      data,
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
      extras: {
        ...EMPTY_ROUND_VIEW_EXTRAS,
        roundPolemica: makePolemica(4, 2.5),
      },
      ratingSheetRequested: false,
    });

    expect(view.reveal).toBeNull();
    expect(view.favoriteTrack).toBeNull();
    for (const disc of view.rail.discs) {
      for (const trackRow of disc.tracks) {
        expect(trackRow.groupAverage).toBeNull();
        expect(trackRow.isFavorite).toBe(false);
      }
    }
  });

  it('revealed round merges social and fills defaults', () => {
    const data = makePageData();
    const anaSocial = {
      reactions: emptyReactionSummaries(),
      comments: [
        {
          id: 'comment-1',
          body: 'Concordo!',
          createdAt: '2026-12-26T11:00:00Z',
          editedAt: null,
          author: {
            id: VIEWER_ID,
            username: 'viewer',
            displayName: 'Caio',
            avatarUrl: null,
            avatarColor: '#222222',
          },
        },
      ],
    };

    const view = buildRoundView({
      data,
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
      extras: {
        ...EMPTY_ROUND_VIEW_EXTRAS,
        socialByReviewId: { 'rev-ana': anaSocial },
      },
      ratingSheetRequested: false,
    });

    expect(view.reveal).not.toBeNull();
    expect(view.reveal?.totalMembers).toBe(4);
    expect(view.reveal?.entries).toHaveLength(2);
    expect(view.reveal?.entries[0]?.social).toEqual(anaSocial);
    expect(view.reveal?.entries[1]?.social).toEqual({
      reactions: emptyReactionSummaries(),
      comments: [],
    });
  });

  it('closed round without reviews keeps favorite track', () => {
    const fav = makeFavoriteTrack();
    const data = makePageData({
      round: {
        ...makePageData().round,
        state: 'closed',
      },
      status: {
        state: 'closed',
        isViewerPicker: false,
        pickWindowOpen: false,
        canRate: false,
        canSeeScores: true,
        canCloseEarly: false,
        missedDeadline: false,
        action: 'reveal',
      },
      comparison: {
        groupId: GROUP_ID,
        ratings: [],
        mean: null,
        stdDev: null,
        ratingCount: 0,
        memberCount: 4,
      },
      favoriteTrack: fav,
    });

    const view = buildRoundView({
      data,
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
      extras: EMPTY_ROUND_VIEW_EXTRAS,
      ratingSheetRequested: false,
    });

    expect(view.reveal).toBeNull();
    expect(view.favoriteTrack).toEqual(fav);
  });

  it('polemica only when closed and controversial', () => {
    const closedData = makePageData({
      round: { ...makePageData().round, state: 'closed' },
      status: { ...makePageData().status, state: 'closed', action: 'reveal' },
    });

    const controversial = makePolemica(3, 1.8);
    const closedControversial = buildRoundView({
      data: closedData,
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
      extras: { ...EMPTY_ROUND_VIEW_EXTRAS, roundPolemica: controversial },
      ratingSheetRequested: false,
    });
    expect(closedControversial.reveal?.roundPolemica).toEqual(controversial);

    const closedBelowThreshold = buildRoundView({
      data: closedData,
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
      extras: { ...EMPTY_ROUND_VIEW_EXTRAS, roundPolemica: makePolemica(3, 1.7) },
      ratingSheetRequested: false,
    });
    expect(closedBelowThreshold.reveal?.roundPolemica).toBeNull();

    const openData = makePageData();
    const openControversial = buildRoundView({
      data: openData,
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
      extras: { ...EMPTY_ROUND_VIEW_EXTRAS, roundPolemica: makePolemica(3, 2.5) },
      ratingSheetRequested: false,
    });
    expect(openControversial.reveal?.roundPolemica).toBeNull();
  });

  it('viewer reads "você" first in close confirmation', () => {
    const progress: RoundProgressMember[] = [
      makeMember(ANA_ID, 'ana', 'Ana', 1, false),
      makeMember(VIEWER_ID, 'viewer', 'Caio', 2, false),
      makeMember(BETO_ID, 'beto', 'Beto', 3, false),
      makeMember(CARLA_ID, 'carla', 'Carla', 4, true),
    ];

    const data = makePageData({
      progress,
      round: {
        ...makePageData().round,
        picker: {
          id: CARLA_ID,
          username: 'carla',
          displayName: 'Carla',
          avatarUrl: null,
          avatarColor: '#333333',
        },
        pickerRotationOrder: 4,
      },
      status: {
        state: 'open',
        isViewerPicker: false,
        pickWindowOpen: false,
        canRate: true,
        canSeeScores: false,
        canCloseEarly: true,
        missedDeadline: false,
        action: 'rate',
      },
    });

    const viewPt = buildRoundView({
      data,
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
      extras: EMPTY_ROUND_VIEW_EXTRAS,
      ratingSheetRequested: false,
    });

    expect(viewPt.closeConfirmationText).toBe(
      formatCloseRoundEarlyConfirmation({
        pendingMemberNames: ['você', 'Ana', 'Beto'],
        nextPickerName: 'Ana',
        isViewerNextPicker: false,
        roundsEnabled: true,
        locale: 'pt-BR',
      }),
    );

    const viewEn = buildRoundView({
      data,
      viewerId: VIEWER_ID,
      locale: 'en',
      extras: EMPTY_ROUND_VIEW_EXTRAS,
      ratingSheetRequested: false,
    });

    expect(viewEn.closeConfirmationText).toBe(
      formatCloseRoundEarlyConfirmation({
        pendingMemberNames: ['you', 'Ana', 'Beto'],
        nextPickerName: 'Ana',
        isViewerNextPicker: false,
        roundsEnabled: true,
        locale: 'en',
      }),
    );
  });

  it('no close confirmation when viewer cannot close early', () => {
    const data = makePageData({
      status: { ...makePageData().status, canCloseEarly: false },
    });

    const view = buildRoundView({
      data,
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
      extras: EMPTY_ROUND_VIEW_EXTRAS,
      ratingSheetRequested: false,
    });

    expect(view.closeConfirmationText).toBeNull();
  });

  it('rail groups tracks by disc ascending', () => {
    const d2p1 = makeTrack('t-2-1', 2, 1, 'Disc 2 Track 1');
    const d1p1 = makeTrack('t-1-1', 1, 1, 'Disc 1 Track 1');
    const d2p2 = makeTrack('t-2-2', 2, 2, 'Disc 2 Track 2');
    const d1p2 = makeTrack('t-1-2', 1, 2, 'Disc 1 Track 2');

    const data = makePageData({
      tracks: [d2p1, d1p1, d2p2, d1p2],
      favoriteTrack: {
        trackId: 't-1-2',
        title: 'Disc 1 Track 2',
        discNumber: 1,
        position: 2,
        averageScore: 9.2,
        ratingCount: 2,
      },
      trackGroupAverages: {
        't-1-2': { averageScore: 9.2, ratingCount: 2 },
      },
    });

    const view = buildRoundView({
      data,
      viewerId: VIEWER_ID,
      locale: 'pt-BR',
      extras: EMPTY_ROUND_VIEW_EXTRAS,
      ratingSheetRequested: false,
    });

    expect(view.rail.showDiscHeadings).toBe(true);
    expect(view.rail.trackCount).toBe(4);
    expect(view.rail.discs.map((d) => d.discNumber)).toEqual([1, 2]);
    expect(view.rail.discs[0]?.tracks.map((t) => t.track.id)).toEqual(['t-1-1', 't-1-2']);
    expect(view.rail.discs[1]?.tracks.map((t) => t.track.id)).toEqual(['t-2-1', 't-2-2']);
    expect(view.rail.discs[0]?.tracks[1]?.isFavorite).toBe(true);
    expect(view.rail.discs[0]?.tracks[1]?.groupAverage).toEqual({
      averageScore: 9.2,
      ratingCount: 2,
    });
  });

  it.each([
    { ratingSheetRequested: true, canRate: true, hasAlbum: true, expected: true },
    { ratingSheetRequested: false, canRate: true, hasAlbum: true, expected: false },
    { ratingSheetRequested: true, canRate: false, hasAlbum: true, expected: false },
    { ratingSheetRequested: true, canRate: true, hasAlbum: false, expected: false },
  ])(
    'shouldOpenRatingSheet requires request=$ratingSheetRequested, canRate=$canRate, hasAlbum=$hasAlbum -> $expected',
    ({ ratingSheetRequested, canRate, hasAlbum, expected }) => {
      const base = makePageData();
      const data = makePageData({
        round: {
          ...base.round,
          album: hasAlbum ? base.round.album : null,
        },
        status: {
          ...base.status,
          canRate,
        },
      });

      const view = buildRoundView({
        data,
        viewerId: VIEWER_ID,
        locale: 'pt-BR',
        extras: EMPTY_ROUND_VIEW_EXTRAS,
        ratingSheetRequested,
      });

      expect(view.shouldOpenRatingSheet).toBe(expected);
    },
  );
});

describe('buildRoundCardData', () => {
  const closedBase = (): RoundPageData => {
    const base = makePageData();
    return makePageData({
      round: { ...base.round, state: 'closed' },
      status: { ...base.status, state: 'closed', canSeeScores: true, action: 'reveal' },
      comparison: {
        groupId: GROUP_ID,
        ratings: [
          {
            reviewId: 'r1',
            userId: ANA_ID,
            username: 'ana',
            displayName: 'Ana',
            avatarUrl: null,
            avatarColor: '#111',
            score: 9,
            body: null,
            favoriteTrackTitle: null,
            tags: [],
            createdAt: '2026-12-25T10:00:00Z',
          },
          {
            reviewId: 'r2',
            userId: VIEWER_ID,
            username: 'viewer',
            displayName: 'Caio',
            avatarUrl: null,
            avatarColor: '#222',
            score: 8,
            body: null,
            favoriteTrackTitle: null,
            tags: [],
            createdAt: '2026-12-25T11:00:00Z',
          },
          {
            reviewId: 'r3',
            userId: BETO_ID,
            username: 'beto',
            displayName: 'Beto',
            avatarUrl: null,
            avatarColor: '#333',
            score: 7.5,
            body: null,
            favoriteTrackTitle: null,
            tags: [],
            createdAt: '2026-12-25T12:00:00Z',
          },
        ],
        mean: 8.17,
        stdDev: 0.62,
        ratingCount: 3,
        memberCount: 3,
      },
      groupScore: {
        score: 8.2,
        exactMean: 8.1666666667,
        formatted: '8.2',
        stdDev: 0.62,
        isControversial: false,
        ratedCount: 3,
        memberCount: 3,
        missingCount: 0,
        isComplete: true,
      },
    });
  };

  it('returns null when round is open, comparison is null, or fewer than 2 ratings', () => {
    expect(buildRoundCardData(makePageData())).toBeNull();

    expect(
      buildRoundCardData({
        ...closedBase(),
        comparison: null,
      }),
    ).toBeNull();

    const oneRating = closedBase();
    expect(
      buildRoundCardData({
        ...oneRating,
        comparison: {
          ...oneRating.comparison!,
          ratings: [oneRating.comparison!.ratings[0]!],
          ratingCount: 1,
        },
      }),
    ).toBeNull();
  });

  it('uses groupScore.score when complete', () => {
    const card = buildRoundCardData(closedBase());
    expect(card).not.toBeNull();
    expect(card?.mean).toBe(8.2);
    expect(card?.ratedCount).toBe(3);
    expect(card?.memberCount).toBe(3);
  });

  it('falls back to comparison.mean when groupScore is incomplete', () => {
    const base = closedBase();
    const card = buildRoundCardData({
      ...base,
      comparison: { ...base.comparison!, mean: 8.17, memberCount: 4 },
      groupScore: {
        score: null,
        exactMean: null,
        formatted: null,
        stdDev: 0.62,
        isControversial: false,
        ratedCount: 3,
        memberCount: 4,
        missingCount: 1,
        isComplete: false,
      },
    });
    expect(card?.mean).toBe(8.17);
    expect(card?.memberCount).toBe(4);
  });

  it('falls back to simple mean of ratings when comparison.mean is null', () => {
    const base = closedBase();
    const card = buildRoundCardData({
      ...base,
      comparison: { ...base.comparison!, mean: null },
      groupScore: null,
    });
    expect(card?.mean).toBeCloseTo((9 + 8 + 7.5) / 3, 6);
  });
});

describe('buildRoundRailView', () => {
  it('builds the same rail as buildRoundView', () => {
    const base = makePageData();
    const nonEmptyExtras = {
      socialByReviewId: {
        'rev-ana': { reactions: emptyReactionSummaries(), comments: [] },
      },
      roundPolemica: makePolemica(4, 2.2),
      resolvedMentions: { users: {}, albums: {}, deezerAlbums: {} },
      sheetTracks: {
        tracks: [makeTrack('track-1', 1, 1, 'Tudo o Que Você Podia Ser')],
        trackRatings: {},
      },
    };

    const fixtures: Array<{ name: string; data: RoundPageData }> = [
      { name: 'open revealed', data: base },
      {
        name: 'closed',
        data: makePageData({
          round: { ...base.round, state: 'closed' },
          status: { ...base.status, state: 'closed', action: 'reveal' },
        }),
      },
      {
        name: 'blind',
        data: makePageData({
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
          favoriteTrack: null,
          trackGroupAverages: {},
        }),
      },
    ];

    for (const { data } of fixtures) {
      for (const locale of ['pt-BR', 'en'] as const) {
        const rail = buildRoundRailView({ data, viewerId: VIEWER_ID, locale });
        const fullView = buildRoundView({
          data,
          viewerId: VIEWER_ID,
          locale,
          extras: nonEmptyExtras,
          ratingSheetRequested: true,
        });
        expect(rail).toEqual(fullView.rail);
      }
    }
  });

  it('never exposes track averages or favorite while blind', () => {
    const base = makePageData();
    const data = makePageData({
      status: {
        ...base.status,
        canRate: true,
        canSeeScores: false,
        action: 'rate',
      },
      favoriteTrack: makeFavoriteTrack(),
      trackGroupAverages: {
        'track-1': { averageScore: 9.5, ratingCount: 3 },
        'track-2': { averageScore: 8.0, ratingCount: 2 },
      },
    });

    const rail = buildRoundRailView({ data, viewerId: VIEWER_ID, locale: 'pt-BR' });
    expect(rail.showTracksSection).toBe(true);
    expect(rail.discs.length).toBeGreaterThan(0);
    for (const disc of rail.discs) {
      for (const row of disc.tracks) {
        expect(row.groupAverage).toBeNull();
        expect(row.isFavorite).toBe(false);
      }
    }
  });
});
