import { describe, expect, it } from 'vitest';
import {
  buildGroupListCards,
  buildProgressSegments,
  formatPickDeadlineShort,
  resolveGroupCover,
  type GroupCoverCandidates,
  type GroupListActiveRoundInput,
  type GroupListExtraContextInput,
  type GroupListGroupInput,
} from './groups-list';

// 2026-12-20 15:00:00Z = 2026-12-20 12:00:00 America/Sao_Paulo (UTC-3)
const NOW_MS = Date.parse('2026-12-20T15:00:00.000Z');

function makeGroup(overrides: Partial<GroupListGroupInput> = {}): GroupListGroupInput {
  return {
    id: overrides.id ?? 'g-1',
    name: overrides.name ?? 'Domingo de Disco',
    memberCount: overrides.memberCount ?? 5,
    albumCount: overrides.albumCount ?? 0,
    memberAvatars: overrides.memberAvatars ?? [],
    createdAt: overrides.createdAt ?? '2026-12-01T12:00:00.000Z',
  };
}

function makeActiveRound(
  overrides: Partial<GroupListActiveRoundInput> = {},
): GroupListActiveRoundInput {
  return {
    roundId: overrides.roundId ?? 'r-1',
    groupId: overrides.groupId ?? 'g-1',
    roundNumber: overrides.roundNumber ?? 13,
    actionState: overrides.actionState ?? 'needs_rating',
    album:
      overrides.album !== undefined
        ? overrides.album
        : {
            id: 'a-1',
            title: 'Clube da Esquina',
            artist: 'Milton Nascimento & Lô Borges',
            coverUrl: 'https://cdn.example/clube.jpg',
          },
    pickerDeadline: overrides.pickerDeadline ?? '2026-12-21T15:00:00.000Z',
    closesAt: overrides.closesAt !== undefined ? overrides.closesAt : '2026-12-23T15:00:00.000Z',
    ratedCount: overrides.ratedCount ?? 2,
    memberCount: overrides.memberCount ?? 5,
  };
}

function makeExtra(
  overrides: Partial<GroupListExtraContextInput> = {},
): GroupListExtraContextInput {
  return {
    awaitingOtherPick: overrides.awaitingOtherPick ?? null,
    lastRevealedRound: overrides.lastRevealedRound ?? null,
    mosaicCoverUrls: overrides.mosaicCoverUrls ?? [],
    latestIndicationAt: overrides.latestIndicationAt ?? null,
  };
}

describe('formatPickDeadlineShort', () => {
  it('formats same-day, tomorrow, multi-day, and expired deadlines in pt-BR and en', () => {
    // 30 minutes left -> "em 30 min" / "in 30 min"
    expect(formatPickDeadlineShort('2026-12-20T15:30:00.000Z', NOW_MS, 'pt-BR')).toBe('em 30 min');
    expect(formatPickDeadlineShort('2026-12-20T15:30:00.000Z', NOW_MS, 'en')).toBe('in 30 min');

    // Later today in America/Sao_Paulo (2026-12-20 22:00 BRT = 2026-12-21 01:00Z)
    expect(formatPickDeadlineShort('2026-12-21T01:00:00.000Z', NOW_MS, 'pt-BR')).toBe('até hoje');
    expect(formatPickDeadlineShort('2026-12-21T01:00:00.000Z', NOW_MS, 'en')).toBe('by today');

    // Tomorrow in America/Sao_Paulo (2026-12-21 15:00 BRT = 2026-12-21 18:00Z)
    expect(formatPickDeadlineShort('2026-12-21T18:00:00.000Z', NOW_MS, 'pt-BR')).toBe('até amanhã');
    expect(formatPickDeadlineShort('2026-12-21T18:00:00.000Z', NOW_MS, 'en')).toBe('by tomorrow');

    // 3 days away
    expect(formatPickDeadlineShort('2026-12-23T15:00:00.000Z', NOW_MS, 'pt-BR')).toBe('em 3 dias');
    expect(formatPickDeadlineShort('2026-12-23T15:00:00.000Z', NOW_MS, 'en')).toBe('in 3 days');

    // Expired
    expect(formatPickDeadlineShort('2026-12-20T14:00:00.000Z', NOW_MS, 'pt-BR')).toBe(
      'prazo encerrado',
    );
    expect(formatPickDeadlineShort('2026-12-20T14:00:00.000Z', NOW_MS, 'en')).toBe(
      'deadline passed',
    );

    // Invalid
    expect(formatPickDeadlineShort('not-a-date', NOW_MS, 'pt-BR')).toBeNull();
  });
});

describe('resolveGroupCover', () => {
  const fullCandidates: GroupCoverCandidates = {
    activeRoundCoverUrl: 'https://cdn.example/active.jpg',
    lastRevealedCoverUrl: 'https://cdn.example/revealed.jpg',
    mosaicCoverUrls: [
      'https://cdn.example/m1.jpg',
      'https://cdn.example/m2.jpg',
      'https://cdn.example/m3.jpg',
      'https://cdn.example/m4.jpg',
      'https://cdn.example/m5.jpg',
    ],
  };

  it('prefers the active open round cover at full opacity', () => {
    expect(resolveGroupCover(fullCandidates)).toEqual({
      kind: 'active_round',
      url: 'https://cdn.example/active.jpg',
      dimmed: false,
    });
  });

  it('falls back to last revealed round cover (dimmed) when active round cover is absent or failed', () => {
    expect(
      resolveGroupCover(fullCandidates, new Set(['https://cdn.example/active.jpg'])),
    ).toEqual({
      kind: 'last_revealed',
      url: 'https://cdn.example/revealed.jpg',
      dimmed: true,
    });

    expect(
      resolveGroupCover({ ...fullCandidates, activeRoundCoverUrl: null }),
    ).toEqual({
      kind: 'last_revealed',
      url: 'https://cdn.example/revealed.jpg',
      dimmed: true,
    });
  });

  it('falls back to 2x2 mosaic (1-4 distinct URLs, dimmed) and drops broken mosaic URLs', () => {
    const res = resolveGroupCover(
      fullCandidates,
      new Set(['https://cdn.example/active.jpg', 'https://cdn.example/revealed.jpg']),
    );
    expect(res).toEqual({
      kind: 'mosaic',
      urls: [
        'https://cdn.example/m1.jpg',
        'https://cdn.example/m2.jpg',
        'https://cdn.example/m3.jpg',
        'https://cdn.example/m4.jpg',
      ],
      dimmed: true,
    });

    const partialRes = resolveGroupCover(
      {
        activeRoundCoverUrl: null,
        lastRevealedCoverUrl: null,
        mosaicCoverUrls: [
          'https://cdn.example/m1.jpg',
          'https://cdn.example/m1.jpg',
          'https://cdn.example/m2.jpg',
          '  ',
        ],
      },
      new Set(['https://cdn.example/m1.jpg']),
    );
    expect(partialRes).toEqual({
      kind: 'mosaic',
      urls: ['https://cdn.example/m2.jpg'],
      dimmed: true,
    });
  });

  it('falls back to plain Capa surface when no cover URL is available or all fail', () => {
    expect(
      resolveGroupCover({
        activeRoundCoverUrl: null,
        lastRevealedCoverUrl: null,
        mosaicCoverUrls: [],
      }),
    ).toEqual({ kind: 'plain', dimmed: true });

    expect(
      resolveGroupCover(
        {
          activeRoundCoverUrl: 'https://cdn.example/active.jpg',
          lastRevealedCoverUrl: 'https://cdn.example/revealed.jpg',
          mosaicCoverUrls: ['https://cdn.example/m1.jpg'],
        },
        new Set([
          'https://cdn.example/active.jpg',
          'https://cdn.example/revealed.jpg',
          'https://cdn.example/m1.jpg',
        ]),
      ),
    ).toEqual({ kind: 'plain', dimmed: true });
  });
});

describe('buildProgressSegments', () => {
  it('places viewer (Agulha), then others (Contraponto), then pending (Linha)', () => {
    expect(buildProgressSegments(3, 5, true)).toEqual([
      'viewer',
      'other',
      'other',
      'pending',
      'pending',
    ]);
    expect(buildProgressSegments(3, 5, false)).toEqual([
      'other',
      'other',
      'other',
      'pending',
      'pending',
    ]);
    expect(buildProgressSegments(0, 3, false)).toEqual(['pending', 'pending', 'pending']);
    expect(buildProgressSegments(1, 1, true)).toEqual(['viewer']);
    expect(buildProgressSegments(5, 3, true)).toEqual(['viewer', 'other', 'other']);
    expect(buildProgressSegments(0, 0, false)).toEqual([]);
  });
});

describe('buildGroupListCards', () => {
  it('orders groups by needs_pick -> needs_rating -> already_rated (deadline asc) -> latest activity desc -> creation desc', () => {
    const groups: GroupListGroupInput[] = [
      makeGroup({ id: 'no-activity-old', name: 'Antigo', createdAt: '2026-10-01T12:00:00.000Z' }),
      makeGroup({ id: 'no-activity-new', name: 'Novo', createdAt: '2026-12-19T12:00:00.000Z' }),
      makeGroup({ id: 'indication-recent', name: 'Indicações', albumCount: 3 }),
      makeGroup({ id: 'revealed-older', name: 'Revelada antiga' }),
      makeGroup({ id: 'other-pick', name: 'Vez do Léo' }),
      makeGroup({ id: 'already-later', name: 'Já avaliou tarde' }),
      makeGroup({ id: 'already-soon', name: 'Já avaliou cedo' }),
      makeGroup({ id: 'rate-later', name: 'Avaliar tarde' }),
      makeGroup({ id: 'rate-soon', name: 'Avaliar cedo' }),
      makeGroup({ id: 'pick-later', name: 'Escolher tarde' }),
      makeGroup({ id: 'pick-soon', name: 'Escolher cedo' }),
    ];

    const activeRounds: GroupListActiveRoundInput[] = [
      makeActiveRound({
        roundId: 'r-already-later',
        groupId: 'already-later',
        actionState: 'already_rated',
        closesAt: '2026-12-25T15:00:00.000Z',
        ratedCount: 4,
        memberCount: 5,
      }),
      makeActiveRound({
        roundId: 'r-already-soon',
        groupId: 'already-soon',
        actionState: 'already_rated',
        closesAt: '2026-12-22T15:00:00.000Z',
        ratedCount: 3,
        memberCount: 5,
      }),
      makeActiveRound({
        roundId: 'r-rate-later',
        groupId: 'rate-later',
        actionState: 'needs_rating',
        closesAt: '2026-12-24T15:00:00.000Z',
      }),
      makeActiveRound({
        roundId: 'r-rate-soon',
        groupId: 'rate-soon',
        actionState: 'needs_rating',
        closesAt: '2026-12-21T15:00:00.000Z',
      }),
      makeActiveRound({
        roundId: 'r-pick-later',
        groupId: 'pick-later',
        actionState: 'needs_pick',
        album: null,
        pickerDeadline: '2026-12-22T15:00:00.000Z',
        closesAt: null,
        ratedCount: 0,
        memberCount: 0,
      }),
      makeActiveRound({
        roundId: 'r-pick-soon',
        groupId: 'pick-soon',
        actionState: 'needs_pick',
        album: null,
        pickerDeadline: '2026-12-21T15:00:00.000Z',
        closesAt: null,
        ratedCount: 0,
        memberCount: 0,
      }),
    ];

    const extraByGroupId = new Map<string, GroupListExtraContextInput>([
      [
        'other-pick',
        makeExtra({
          awaitingOtherPick: {
            roundId: 'r-other',
            roundNumber: 8,
            pickerName: 'Léo',
            pickerDeadline: '2026-12-21T15:00:00.000Z',
            createdAt: '2026-12-20T10:00:00.000Z',
          },
        }),
      ],
      [
        'indication-recent',
        makeExtra({
          latestIndicationAt: '2026-12-18T12:00:00.000Z',
          mosaicCoverUrls: ['https://cdn.example/ind1.jpg'],
        }),
      ],
      [
        'revealed-older',
        makeExtra({
          lastRevealedRound: {
            roundId: 'r-rev',
            roundNumber: 4,
            albumTitle: 'Kind of Blue',
            albumArtist: 'Miles Davis',
            coverUrl: 'https://cdn.example/kob.jpg',
            groupScoreFormatted: '7.9',
            activityAt: '2026-12-15T12:00:00.000Z',
          },
        }),
      ],
    ]);

    const cards = buildGroupListCards({
      groups,
      activeRounds,
      extraByGroupId,
      nowMs: NOW_MS,
      locale: 'pt-BR',
    });

    expect(cards.map((c) => c.groupId)).toEqual([
      'pick-soon',
      'pick-later',
      'rate-soon',
      'rate-later',
      'already-soon',
      'already-later',
      'other-pick',
      'indication-recent',
      'revealed-older',
      'no-activity-new',
      'no-activity-old',
    ]);

    // Only the FIRST actionable card gets lime (isPrimary: true); all other actions are neutral.
    const primaryActions = cards.filter((c) => c.action?.isPrimary);
    expect(primaryActions).toHaveLength(1);
    expect(primaryActions[0]?.groupId).toBe('pick-soon');
    expect(primaryActions[0]?.action).toEqual({
      kind: 'pick',
      href: '/buscar?grupo=pick-soon&rodada=r-pick-soon',
      isPrimary: true,
    });

    // Subsequent actionable cards have neutral actions
    expect(cards[1]?.action).toEqual({
      kind: 'pick',
      href: '/buscar?grupo=pick-later&rodada=r-pick-later',
      isPrimary: false,
    });
    expect(cards[2]?.action).toEqual({
      kind: 'rate',
      href: '/grupos/rate-soon/rodadas/13?avaliar=1',
      isPrimary: false,
    });

    // Non-actionable cards have NO action button
    for (const card of cards.slice(4)) {
      expect(card.action).toBeNull();
    }
  });

  it('gives lime to the first needs_rating action when no group is needs_pick', () => {
    const cards = buildGroupListCards({
      groups: [
        makeGroup({ id: 'g-rate-1', name: 'Grupo A' }),
        makeGroup({ id: 'g-rate-2', name: 'Grupo B' }),
      ],
      activeRounds: [
        makeActiveRound({
          roundId: 'r-1',
          groupId: 'g-rate-1',
          roundNumber: 5,
          actionState: 'needs_rating',
          closesAt: '2026-12-22T15:00:00.000Z',
        }),
        makeActiveRound({
          roundId: 'r-2',
          groupId: 'g-rate-2',
          roundNumber: 9,
          actionState: 'needs_rating',
          closesAt: '2026-12-23T15:00:00.000Z',
        }),
      ],
      extraByGroupId: new Map(),
      nowMs: NOW_MS,
      locale: 'pt-BR',
    });

    expect(cards[0]?.action).toEqual({
      kind: 'rate',
      href: '/grupos/g-rate-1/rodadas/5?avaliar=1',
      isPrimary: true,
    });
    expect(cards[1]?.action?.isPrimary).toBe(false);
  });

  it('derives all status variants, progress bars, and cover candidate chains accurately', () => {
    const groups: GroupListGroupInput[] = [
      makeGroup({ id: 'g-pick', name: 'Pick' }),
      makeGroup({ id: 'g-rate', name: 'Rate' }),
      makeGroup({ id: 'g-done', name: 'Done' }),
      makeGroup({ id: 'g-wait', name: 'Wait' }),
      makeGroup({ id: 'g-last', name: 'Last' }),
      makeGroup({ id: 'g-ind', name: 'Ind', albumCount: 4 }),
      makeGroup({ id: 'g-empty', name: 'Empty', albumCount: 0 }),
    ];

    const activeRounds: GroupListActiveRoundInput[] = [
      makeActiveRound({
        roundId: 'r-pick',
        groupId: 'g-pick',
        roundNumber: 2,
        actionState: 'needs_pick',
        album: null,
        pickerDeadline: '2026-12-21T15:00:00.000Z',
        closesAt: null,
        ratedCount: 0,
        memberCount: 0,
      }),
      makeActiveRound({
        roundId: 'r-rate',
        groupId: 'g-rate',
        roundNumber: 13,
        actionState: 'needs_rating',
        album: {
          id: 'a-clube',
          title: 'Clube da Esquina',
          artist: 'Milton',
          coverUrl: 'https://cdn.example/clube.jpg',
        },
        ratedCount: 2,
        memberCount: 5,
      }),
      makeActiveRound({
        roundId: 'r-done',
        groupId: 'g-done',
        roundNumber: 13,
        actionState: 'already_rated',
        album: {
          id: 'a-brat',
          title: 'BRAT',
          artist: 'Charli',
          coverUrl: 'https://cdn.example/brat.jpg',
        },
        ratedCount: 3,
        memberCount: 5,
      }),
    ];

    const extraByGroupId = new Map<string, GroupListExtraContextInput>([
      [
        'g-pick',
        makeExtra({
          lastRevealedRound: {
            roundId: 'r-prev',
            roundNumber: 1,
            albumTitle: 'Blonde',
            albumArtist: 'Frank Ocean',
            coverUrl: 'https://cdn.example/blonde.jpg',
            groupScoreFormatted: '8.5',
            activityAt: '2026-12-10T12:00:00.000Z',
          },
        }),
      ],
      [
        'g-wait',
        makeExtra({
          awaitingOtherPick: {
            roundId: 'r-wait',
            roundNumber: 6,
            pickerName: 'Léo',
            pickerDeadline: '2026-12-21T15:00:00.000Z',
            createdAt: '2026-12-20T12:00:00.000Z',
          },
        }),
      ],
      [
        'g-last',
        makeExtra({
          lastRevealedRound: {
            roundId: 'r-last',
            roundNumber: 7,
            albumTitle: 'Kind of Blue',
            albumArtist: 'Miles Davis',
            coverUrl: 'https://cdn.example/kob.jpg',
            groupScoreFormatted: '7.9',
            activityAt: '2026-12-19T12:00:00.000Z',
          },
        }),
      ],
      [
        'g-ind',
        makeExtra({
          mosaicCoverUrls: ['https://cdn.example/m1.jpg', 'https://cdn.example/m2.jpg'],
          latestIndicationAt: '2026-12-18T12:00:00.000Z',
        }),
      ],
    ]);

    const cards = buildGroupListCards({
      groups,
      activeRounds,
      extraByGroupId,
      nowMs: NOW_MS,
      locale: 'pt-BR',
    });

    const byId = new Map(cards.map((c) => [c.groupId, c]));

    // needs_pick: no album yet -> cover falls back to last revealed (dimmed), no progress bar
    expect(byId.get('g-pick')?.status).toEqual({
      kind: 'needs_pick',
      roundNumber: 2,
      deadlineLabel: 'até amanhã',
    });
    expect(byId.get('g-pick')?.progress).toBeNull();
    expect(resolveGroupCover(byId.get('g-pick')!.coverCandidates)).toEqual({
      kind: 'last_revealed',
      url: 'https://cdn.example/blonde.jpg',
      dimmed: true,
    });

    // needs_rating: active cover full opacity + progress bar without viewer segment
    expect(byId.get('g-rate')?.status).toEqual({
      kind: 'needs_rating',
      roundNumber: 13,
      albumTitle: 'Clube da Esquina',
    });
    expect(byId.get('g-rate')?.progress).toEqual({
      ratedCount: 2,
      memberCount: 5,
      segments: ['other', 'other', 'pending', 'pending', 'pending'],
      ariaLabel: '2 de 5 já avaliaram',
    });
    expect(resolveGroupCover(byId.get('g-rate')!.coverCandidates)).toEqual({
      kind: 'active_round',
      url: 'https://cdn.example/clube.jpg',
      dimmed: false,
    });

    // already_rated: active cover full opacity + progress bar WITH viewer segment
    expect(byId.get('g-done')?.status).toEqual({
      kind: 'already_rated',
      roundNumber: 13,
      ratedCount: 3,
      memberCount: 5,
    });
    expect(byId.get('g-done')?.progress).toEqual({
      ratedCount: 3,
      memberCount: 5,
      segments: ['viewer', 'other', 'other', 'pending', 'pending'],
      ariaLabel: '3 de 5 já avaliaram',
    });

    // awaiting_other_pick: no progress bar, no action
    expect(byId.get('g-wait')?.status).toEqual({
      kind: 'awaiting_other_pick',
      roundNumber: 6,
      pickerName: 'Léo',
    });
    expect(byId.get('g-wait')?.progress).toBeNull();
    expect(byId.get('g-wait')?.action).toBeNull();

    // last_revealed: album title + group score
    expect(byId.get('g-last')?.status).toEqual({
      kind: 'last_revealed',
      albumTitle: 'Kind of Blue',
      groupScoreFormatted: '7.9',
    });

    // indications_only & no_rounds
    expect(byId.get('g-ind')?.status).toEqual({
      kind: 'indications_only',
      albumCount: 4,
    });
    expect(byId.get('g-empty')?.status).toEqual({
      kind: 'no_rounds',
    });
  });
});
