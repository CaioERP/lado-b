import { describe, expect, it } from 'vitest';
import type { ViewerActiveRoundCard } from '@/lib/data/rounds';
import {
  buildNotificationTodoItems,
  extractMentionExcerpt,
  extractNotificationPayloadMeta,
  formatRoundOpenedSubtext,
  groupActivityNotifications,
  isNotificationsRailPath,
  isTaskNotificationKind,
  TASK_NOTIFICATION_KINDS,
  type EnrichedNotificationItem,
  type NotificationActorProfile,
  type TaggedIndicationInput,
} from '@/lib/domain/notifications';
import { renderNotification, type NotificationKind } from '@/lib/domain/social';

function makeActor(
  id: string,
  name: string,
  username = name.toLowerCase(),
): NotificationActorProfile {
  return {
    id,
    username,
    displayName: name,
    avatarUrl: null,
    avatarColor: '#b9a6ff',
  };
}

function makeEnriched(
  overrides: Partial<EnrichedNotificationItem> & {
    id: string;
    kind: NotificationKind;
    payload?: Record<string, unknown>;
    createdAt: string;
  },
  locale: 'pt-BR' | 'en' = 'pt-BR',
): EnrichedNotificationItem {
  const payload = overrides.payload ?? {};
  const rendered = renderNotification(overrides.kind, payload, locale);
  return {
    id: overrides.id,
    kind: overrides.kind,
    text: overrides.text ?? rendered.text,
    href: overrides.href ?? rendered.href,
    iconKind: overrides.iconKind ?? rendered.iconKind,
    readAt: overrides.readAt ?? null,
    createdAt: overrides.createdAt,
    meta: overrides.meta ?? extractNotificationPayloadMeta(payload),
    actor: overrides.actor ?? null,
    secondaryActors: overrides.secondaryActors ?? [],
    album: overrides.album ?? null,
    mentionExcerpt: overrides.mentionExcerpt ?? null,
    viewerFollowsActor: overrides.viewerFollowsActor ?? false,
  };
}

describe('task notification kinds and route helper', () => {
  it('identifies the three task kinds excluded from Atividade', () => {
    expect(TASK_NOTIFICATION_KINDS).toEqual([
      'your_turn_to_pick',
      'pick_deadline_soon',
      'round_closing_soon',
    ]);
    expect(isTaskNotificationKind('your_turn_to_pick')).toBe(true);
    expect(isTaskNotificationKind('pick_deadline_soon')).toBe(true);
    expect(isTaskNotificationKind('round_closing_soon')).toBe(true);
    expect(isTaskNotificationKind('round_opened')).toBe(false);
    expect(isTaskNotificationKind('round_revealed')).toBe(false);
    expect(isTaskNotificationKind('comment')).toBe(false);
  });

  it('matches only /notificacoes paths for the notifications right rail', () => {
    expect(isNotificationsRailPath('/notificacoes')).toBe(true);
    expect(isNotificationsRailPath('/notificacoes/')).toBe(true);
    expect(isNotificationsRailPath('/Notificacoes')).toBe(true);
    expect(isNotificationsRailPath('/grupos')).toBe(false);
    expect(isNotificationsRailPath('/notificacoes/extra')).toBe(false);
    expect(isNotificationsRailPath(null)).toBe(false);
  });
});

describe('extractMentionExcerpt', () => {
  const viewerId = '11111111-1111-4111-8111-111111111111';
  const otherId = '22222222-2222-4222-8222-222222222222';
  const albumId = '33333333-3333-4333-8333-333333333333';

  it('returns null for empty or whitespace-only bodies', () => {
    expect(extractMentionExcerpt(null, viewerId)).toBeNull();
    expect(extractMentionExcerpt('   \n  ', viewerId)).toBeNull();
  });

  it('strips raw mention markup and highlights the viewer @mention in short bodies', () => {
    const body = `Me lembrou #[Rodeo](album:${albumId}) e acho que @[Nina](user:${viewerId}) ia curtir muito.`;
    const excerpt = extractMentionExcerpt(body, viewerId, 100);
    expect(excerpt).toEqual({
      before: 'Me lembrou Rodeo e acho que ',
      highlight: '@Nina',
      after: ' ia curtir muito.',
    });
  });

  it('centers an ~80 char window around the viewer mention in long reviews without raw syntax', () => {
    const body =
      'Esse disco começa devagar, cresce bastante na segunda metade com arranjos de cordas bem densos e ' +
      `quando entrou a faixa sete eu lembrei na hora da @[Nina](user:${viewerId}) comentando sobre ` +
      `#[Blonde](album:${albumId}) e @[Rafa](user:${otherId}) falando do mesmo produtor ano passado.`;

    const excerpt = extractMentionExcerpt(body, viewerId, 80);
    expect(excerpt).not.toBeNull();
    expect(excerpt!.highlight).toBe('@Nina');
    expect(excerpt!.before.startsWith('…')).toBe(true);
    expect(excerpt!.after.endsWith('…')).toBe(true);
    const combined = `${excerpt!.before}${excerpt!.highlight}${excerpt!.after}`;
    expect(combined).not.toContain('](user:');
    expect(combined).not.toContain('](album:');
    expect(combined.length).toBeLessThanOrEqual(86);
  });

  it('gracefully falls back to a leading excerpt if the mention token was later removed', () => {
    const excerpt = extractMentionExcerpt('Disco incrível do começo ao fim.', viewerId, 80);
    expect(excerpt).toEqual({
      before: 'Disco incrível do começo ao fim.',
      highlight: null,
      after: '',
    });
  });
});

describe('formatRoundOpenedSubtext', () => {
  // Wed Dec 16, 2026 14:00 local
  const now = new Date(2026, 11, 16, 14, 0, 0);

  it('formats today, yesterday, weekday with pt-BR gender, and older dates', () => {
    const today = new Date(2026, 11, 16, 9, 0, 0).toISOString();
    const yesterday = new Date(2026, 11, 15, 10, 0, 0).toISOString();
    const monday = new Date(2026, 11, 14, 10, 0, 0).toISOString(); // Mon
    const sunday = new Date(2026, 11, 13, 10, 0, 0).toISOString(); // Sun
    const older = new Date(2026, 11, 1, 10, 0, 0).toISOString();

    expect(formatRoundOpenedSubtext(today, now, 'pt-BR')).toBe('abriu hoje');
    expect(formatRoundOpenedSubtext(yesterday, now, 'pt-BR')).toBe('abriu ontem');
    expect(formatRoundOpenedSubtext(monday, now, 'pt-BR')).toBe('abriu na seg');
    expect(formatRoundOpenedSubtext(sunday, now, 'pt-BR')).toBe('abriu no dom');
    expect(formatRoundOpenedSubtext(older, now, 'pt-BR')).toMatch(/^abriu em 1/);

    expect(formatRoundOpenedSubtext(today, now, 'en')).toBe('opened today');
    expect(formatRoundOpenedSubtext(yesterday, now, 'en')).toBe('opened yesterday');
    expect(formatRoundOpenedSubtext(monday, now, 'en')).toBe('opened Mon');
  });
});

describe('buildNotificationTodoItems', () => {
  const nowMs = Date.parse('2026-12-20T12:00:00.000Z');

  const makeRound = (
    overrides: Partial<ViewerActiveRoundCard> & {
      roundId: string;
      actionState: ViewerActiveRoundCard['actionState'];
    },
  ): ViewerActiveRoundCard => ({
    roundId: overrides.roundId,
    groupId: overrides.groupId ?? 'g-1',
    groupName: overrides.groupName ?? 'Domingo de Disco',
    roundNumber: overrides.roundNumber ?? 5,
    actionState: overrides.actionState,
    album: overrides.album ?? null,
    pickerDeadline: overrides.pickerDeadline ?? '2026-12-21T12:00:00.000Z',
    closesAt: overrides.closesAt ?? '2026-12-23T12:00:00.000Z',
    ratedCount: overrides.ratedCount ?? 1,
    memberCount: overrides.memberCount ?? 4,
  });

  const makeTag = (
    overrides: Partial<TaggedIndicationInput> & { albumId: string },
  ): TaggedIndicationInput => ({
    groupId: overrides.groupId ?? 'g-1',
    groupName: overrides.groupName ?? 'Domingo de Disco',
    albumId: overrides.albumId,
    albumTitle: overrides.albumTitle ?? `Album ${overrides.albumId}`,
    albumArtist: overrides.albumArtist ?? 'Artist',
    albumCoverUrl: overrides.albumCoverUrl ?? null,
    taggedById: overrides.taggedById ?? 'u-leo',
    taggedByName: overrides.taggedByName ?? 'Léo',
    createdAt: overrides.createdAt ?? '2026-12-19T12:00:00.000Z',
  });

  it('orders needs_pick -> needs_rating (closest deadline first) -> indications (max 3), ignoring already_rated, with only the first button lime', () => {
    const activeRounds: ViewerActiveRoundCard[] = [
      makeRound({
        roundId: 'r-already',
        actionState: 'already_rated',
        album: { id: 'a0', title: 'Done', artist: 'A', year: 2020, coverUrl: null },
      }),
      makeRound({
        roundId: 'r-rate-late',
        groupId: 'g-2',
        groupName: 'Sexta Jazz',
        roundNumber: 8,
        actionState: 'needs_rating',
        closesAt: '2026-12-25T12:00:00.000Z',
        album: {
          id: 'a-late',
          title: 'Kind of Blue',
          artist: 'Miles Davis',
          year: 1959,
          coverUrl: 'https://img/kob.jpg',
        },
      }),
      makeRound({
        roundId: 'r-rate-soon',
        groupId: 'g-1',
        groupName: 'Domingo de Disco',
        roundNumber: 12,
        actionState: 'needs_rating',
        closesAt: '2026-12-21T12:00:00.000Z',
        album: {
          id: 'a-soon',
          title: 'Clube da Esquina',
          artist: 'Milton',
          year: 1972,
          coverUrl: 'https://img/clube.jpg',
        },
      }),
      makeRound({
        roundId: 'r-pick-1',
        groupId: 'g-3',
        groupName: 'Quinta do vinil',
        roundNumber: 13,
        actionState: 'needs_pick',
        pickerDeadline: '2026-12-20T18:00:00.000Z',
      }),
    ];

    const taggedIndications: TaggedIndicationInput[] = [
      makeTag({ albumId: 't1', albumTitle: 'GNX', createdAt: '2026-12-18T10:00:00.000Z' }),
      makeTag({ albumId: 't2', albumTitle: 'Brat', createdAt: '2026-12-20T10:00:00.000Z' }),
      makeTag({
        albumId: 't2',
        groupId: 'g-2',
        albumTitle: 'Brat',
        createdAt: '2026-12-19T10:00:00.000Z',
      }), // duplicate album
      makeTag({ albumId: 't3', albumTitle: 'Transa', createdAt: '2026-12-19T15:00:00.000Z' }),
      makeTag({ albumId: 't4', albumTitle: 'Blonde', createdAt: '2026-12-15T10:00:00.000Z' }), // 4th -> capped out
    ];

    const groupCoverById = new Map<string, string | null>([['g-3', 'https://img/group3.jpg']]);

    const items = buildNotificationTodoItems({
      activeRounds,
      taggedIndications,
      groupCoverById,
      nowMs,
      locale: 'pt-BR',
    });

    expect(items.map((item) => item.id)).toEqual([
      'pick:r-pick-1',
      'rate:r-rate-soon',
      'rate:r-rate-late',
      'tag:g-1:t2',
      'tag:g-1:t3',
      'tag:g-1:t1',
    ]);

    // Only index 0 is lime (primary)
    expect(items.map((item) => item.isPrimary)).toEqual([true, false, false, false, false, false]);

    expect(items[0]).toMatchObject({
      kind: 'needs_pick',
      coverUrl: 'https://img/group3.jpg',
      ctaHref: '/buscar?grupo=g-3&rodada=r-pick-1',
      ctaLabel: 'Escolher',
    });
    expect(items[0]!.text).toBe('Sua vez de escolher em Quinta do vinil · prazo em 6 h');

    expect(items[1]).toMatchObject({
      kind: 'needs_rating',
      coverUrl: 'https://img/clube.jpg',
      ctaHref: '/grupos/g-1/rodadas/12?avaliar=1',
      ctaLabel: 'Avaliar',
    });
    expect(items[1]!.text).toBe('Falta a sua nota · Clube da Esquina · fecha em 24 h');

    expect(items[3]).toMatchObject({
      kind: 'indication',
      text: 'Léo acha que você vai gostar de Brat',
      ctaLabel: 'Quero ouvir',
      rowHref: '/grupos/g-1?aba=indicacoes',
    });
  });

  it('renders English copy cleanly when locale is en', () => {
    const items = buildNotificationTodoItems({
      activeRounds: [
        makeRound({
          roundId: 'r-rate',
          actionState: 'needs_rating',
          closesAt: '2026-12-22T12:00:00.000Z',
          album: { id: 'a1', title: 'Blonde', artist: 'Frank Ocean', year: 2016, coverUrl: null },
        }),
      ],
      taggedIndications: [makeTag({ albumId: 't1', albumTitle: 'GNX', taggedByName: 'Nina' })],
      nowMs,
      locale: 'en',
    });

    expect(items).toHaveLength(2);
    expect(items[0]!.text).toBe('Needs your score · Blonde · closes in 2 days');
    expect(items[0]!.ctaLabel).toBe('Rate');
    expect(items[0]!.isPrimary).toBe(true);
    expect(items[1]!.text).toBe('Nina thinks you’ll like GNX');
    expect(items[1]!.ctaLabel).toBe('Want to listen');
    expect(items[1]!.isPrimary).toBe(false);
  });
});

describe('groupActivityNotifications', () => {
  const now = new Date(2026, 11, 16, 14, 0, 0); // Wed Dec 16, 2026

  it('filters out task kinds and active Para fazer group_album_tag items', () => {
    const items: EnrichedNotificationItem[] = [
      makeEnriched({ id: 'n1', kind: 'your_turn_to_pick', createdAt: '2026-12-16T13:00:00Z' }),
      makeEnriched({ id: 'n2', kind: 'pick_deadline_soon', createdAt: '2026-12-16T12:00:00Z' }),
      makeEnriched({ id: 'n3', kind: 'round_closing_soon', createdAt: '2026-12-16T11:00:00Z' }),
      makeEnriched({
        id: 'n4',
        kind: 'group_album_tag',
        createdAt: '2026-12-16T10:00:00Z',
        payload: {
          actor_display_name: 'Léo',
          album_id: 'alb-active',
          album_title: 'GNX',
          group_id: 'g1',
        },
      }),
      makeEnriched({
        id: 'n5',
        kind: 'group_album_tag',
        createdAt: '2026-12-15T10:00:00Z',
        payload: {
          actor_display_name: 'Léo',
          album_id: 'alb-done',
          album_title: 'Transa',
          group_id: 'g1',
        },
      }),
    ];

    const grouped = groupActivityNotifications(items, {
      activeTodoTagAlbumIds: new Set(['alb-active']),
      now,
      locale: 'pt-BR',
    });

    expect(grouped).toHaveLength(1);
    expect(grouped[0]!.id).toBe('n5');
    expect(grouped[0]!.text).toBe('Léo acha que você vai gostar de Transa');
  });

  it('merges round_opened and round_revealed for the same round_id into one row with latest timestamp and combined read state', () => {
    const mondayIso = new Date(2026, 11, 14, 10, 0, 0).toISOString();
    const wedIso = new Date(2026, 11, 16, 11, 0, 0).toISOString();

    const items: EnrichedNotificationItem[] = [
      makeEnriched({
        id: 'rev-1',
        kind: 'round_revealed',
        readAt: '2026-12-16T12:00:00Z', // read
        createdAt: wedIso,
        payload: {
          round_id: 'round-12',
          round_number: 12,
          group_id: 'g1',
          group_name: 'Quinta do vinil',
          album_id: 'alb-1',
          album_title: 'Clube da Esquina',
        },
        album: {
          id: 'alb-1',
          title: 'Clube da Esquina',
          artist: 'Milton',
          coverUrl: 'https://img/clube.jpg',
        },
      }),
      makeEnriched({
        id: 'open-1',
        kind: 'round_opened',
        readAt: null, // unread -> merged row must be unread!
        createdAt: mondayIso,
        payload: {
          round_id: 'round-12',
          round_number: 12,
          group_id: 'g1',
          group_name: 'Quinta do vinil',
          album_id: 'alb-1',
          album_title: 'Clube da Esquina',
        },
      }),
    ];

    const grouped = groupActivityNotifications(items, { now, locale: 'pt-BR' });
    expect(grouped).toHaveLength(1);
    const row = grouped[0]!;
    expect(row.ids).toEqual(['rev-1', 'open-1']);
    expect(row.unreadIds).toEqual(['open-1']);
    expect(row.unread).toBe(true);
    expect(row.createdAt).toBe(wedIso);
    expect(row.text).toBe('Rodada 12 · Quinta do vinil · notas reveladas');
    expect(row.subtext).toBe('abriu na seg');
    expect(row.href).toBe('/grupos/g1/rodadas/12');
    expect(row.visual).toEqual({
      kind: 'cover',
      coverUrl: 'https://img/clube.jpg',
      seed: 'Milton-Clube da Esquina',
    });
  });

  it('merges comments on the same review_id joining actors (2, 3+, and repeated same actor)', () => {
    const nina = makeActor('u-nina', 'Nina');
    const leo = makeActor('u-leo', 'Léo');
    const bia = makeActor('u-bia', 'Bia');

    // Two distinct actors on own review
    const twoActors = groupActivityNotifications(
      [
        makeEnriched({
          id: 'c2',
          kind: 'comment',
          readAt: null,
          createdAt: '2026-12-16T13:00:00Z',
          actor: nina,
          payload: {
            actor_id: 'u-nina',
            actor_display_name: 'Nina',
            review_id: 'rev-1',
            album_title: 'Blonde',
            is_review_author: true,
            group_id: 'g1',
            round_number: 2,
          },
        }),
        makeEnriched({
          id: 'c1',
          kind: 'comment',
          readAt: '2026-12-16T12:00:00Z',
          createdAt: '2026-12-16T11:00:00Z',
          actor: leo,
          payload: {
            actor_id: 'u-leo',
            actor_display_name: 'Léo',
            review_id: 'rev-1',
            album_title: 'Blonde',
            is_review_author: true,
            group_id: 'g1',
            round_number: 2,
          },
        }),
      ],
      { now, locale: 'pt-BR' },
    );

    expect(twoActors).toHaveLength(1);
    expect(twoActors[0]!.text).toBe('Nina e Léo comentaram na sua avaliação de Blonde');
    expect(twoActors[0]!.ids).toEqual(['c2', 'c1']);
    expect(twoActors[0]!.unreadIds).toEqual(['c2']);
    expect(twoActors[0]!.unread).toBe(true);
    expect(twoActors[0]!.visual).toEqual({
      kind: 'avatars',
      actors: [nina, leo],
      fallbackIcon: 'comment',
    });

    // Three distinct actors on own review (English)
    const threeActorsEn = groupActivityNotifications(
      [
        makeEnriched(
          {
            id: 'c3',
            kind: 'comment',
            createdAt: '2026-12-16T13:00:00Z',
            actor: nina,
            payload: {
              actor_id: 'u-nina',
              actor_display_name: 'Nina',
              review_id: 'rev-2',
              album_title: 'Brat',
              is_review_author: true,
            },
          },
          'en',
        ),
        makeEnriched(
          {
            id: 'c2',
            kind: 'comment',
            createdAt: '2026-12-16T12:00:00Z',
            actor: leo,
            payload: {
              actor_id: 'u-leo',
              actor_display_name: 'Léo',
              review_id: 'rev-2',
              album_title: 'Brat',
              is_review_author: true,
            },
          },
          'en',
        ),
        makeEnriched(
          {
            id: 'c1',
            kind: 'comment',
            createdAt: '2026-12-16T11:00:00Z',
            actor: bia,
            payload: {
              actor_id: 'u-bia',
              actor_display_name: 'Bia',
              review_id: 'rev-2',
              album_title: 'Brat',
              is_review_author: true,
            },
          },
          'en',
        ),
      ],
      { now, locale: 'en' },
    );

    expect(threeActorsEn).toHaveLength(1);
    expect(threeActorsEn[0]!.text).toBe('Nina, Léo, and 1 other commented on your review of Brat');
    expect(threeActorsEn[0]!.visual.kind === 'avatars' && threeActorsEn[0]!.visual.actors).toEqual([
      nina,
      leo,
    ]);

    // Same actor twice on someone else's review
    const repeatedSameActor = groupActivityNotifications(
      [
        makeEnriched({
          id: 'c2',
          kind: 'comment',
          createdAt: '2026-12-16T13:00:00Z',
          actor: nina,
          payload: {
            actor_id: 'u-nina',
            actor_display_name: 'Nina',
            review_id: 'rev-3',
            album_title: 'Transa',
            is_review_author: false,
            review_author_display_name: 'Rafa',
          },
        }),
        makeEnriched({
          id: 'c1',
          kind: 'comment',
          createdAt: '2026-12-16T12:00:00Z',
          actor: nina,
          payload: {
            actor_id: 'u-nina',
            actor_display_name: 'Nina',
            review_id: 'rev-3',
            album_title: 'Transa',
            is_review_author: false,
            review_author_display_name: 'Rafa',
          },
        }),
      ],
      { now, locale: 'pt-BR' },
    );

    expect(repeatedSameActor[0]!.text).toBe(
      'Nina comentou 2 vezes na avaliação de Rafa sobre Transa',
    );
  });

  it('shows up to two overlapping actors on aggregated reactions, follow-back on unfollowed new_follower, mention excerpt, and retro icon', () => {
    const nina = makeActor('u-nina', 'Nina', 'nina');
    const leo = makeActor('u-leo', 'Léo', 'leo');

    const grouped = groupActivityNotifications(
      [
        makeEnriched({
          id: 'rx-1',
          kind: 'reaction',
          createdAt: '2026-12-16T13:00:00Z',
          actor: nina,
          secondaryActors: [leo],
          payload: {
            actor_id: 'u-nina',
            actor_display_name: 'Nina',
            other_actors_count: 2,
            album_title: 'Blonde',
          },
        }),
        makeEnriched({
          id: 'fl-1',
          kind: 'new_follower',
          createdAt: '2026-12-16T12:00:00Z',
          actor: leo,
          viewerFollowsActor: false,
          payload: { actor_id: 'u-leo', actor_username: 'leo', actor_display_name: 'Léo' },
        }),
        makeEnriched({
          id: 'fl-2',
          kind: 'new_follower',
          createdAt: '2026-12-16T11:30:00Z',
          actor: nina,
          viewerFollowsActor: true,
          payload: { actor_id: 'u-nina', actor_username: 'nina', actor_display_name: 'Nina' },
        }),
        makeEnriched({
          id: 'mn-1',
          kind: 'review_mention',
          createdAt: '2026-12-16T11:00:00Z',
          actor: leo,
          mentionExcerpt: { before: 'Lembrei da ', highlight: '@Nina', after: ' na faixa 3' },
          payload: {
            actor_id: 'u-leo',
            actor_display_name: 'Léo',
            album_title: 'Brat',
            review_id: 'rev-9',
            album_id: 'alb-9',
          },
        }),
        makeEnriched({
          id: 'rt-1',
          kind: 'weekly_retro',
          createdAt: '2026-12-16T10:00:00Z',
          payload: { review_count: 4 },
        }),
      ],
      { now, locale: 'pt-BR' },
    );

    expect(grouped).toHaveLength(5);
    expect(grouped[0]!.visual).toEqual({
      kind: 'avatars',
      actors: [nina, leo],
      fallbackIcon: 'reaction',
    });
    expect(grouped[1]!.followBack).toEqual({
      actorId: 'u-leo',
      actorUsername: 'leo',
      actorName: 'Léo',
    });
    expect(grouped[2]!.followBack).toBeNull();
    expect(grouped[3]!.mentionExcerpt).toEqual({
      before: 'Lembrei da ',
      highlight: '@Nina',
      after: ' na faixa 3',
    });
    expect(grouped[4]!.visual).toEqual({ kind: 'retro' });
  });

  it('falls back cleanly when an actor profile is deleted or missing and keeps distinct rounds separate', () => {
    const grouped = groupActivityNotifications(
      [
        makeEnriched({
          id: 'f-deleted',
          kind: 'new_follower',
          createdAt: '2026-12-16T13:00:00Z',
          actor: null,
          payload: { actor_display_name: 'Conta Antiga' },
        }),
        makeEnriched({
          id: 'r-2',
          kind: 'round_opened',
          createdAt: '2026-12-16T12:00:00Z',
          payload: {
            round_id: 'round-2',
            round_number: 2,
            group_id: 'g1',
            group_name: 'G',
            album_title: 'A',
          },
        }),
        makeEnriched({
          id: 'r-1',
          kind: 'round_revealed',
          createdAt: '2026-12-16T11:00:00Z',
          payload: {
            round_id: 'round-1',
            round_number: 1,
            group_id: 'g1',
            group_name: 'G',
            album_title: 'B',
          },
        }),
      ],
      { now, locale: 'pt-BR' },
    );

    expect(grouped).toHaveLength(3);
    expect(grouped[0]!.followBack).toBeNull();
    expect(grouped[0]!.visual).toEqual({
      kind: 'avatars',
      actors: [
        {
          id: 'fallback:Conta Antiga',
          username: null,
          displayName: 'Conta Antiga',
          avatarUrl: null,
          avatarColor: null,
        },
      ],
      fallbackIcon: 'follow',
    });
    expect(grouped[1]!.ids).toEqual(['r-2']);
    expect(grouped[2]!.ids).toEqual(['r-1']);
  });
});
