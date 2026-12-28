import { describe, expect, it } from 'vitest';
import {
  buildPushMessage,
  buildTestPushMessage,
  getPushKindGroups,
  getPushKindOptions,
  getPushUrgency,
  isPushKindEnabled,
  PUSH_KIND_GROUPS,
  PUSH_KIND_OPTIONS,
  sanitizePushUrl,
  validateDisabledKinds,
  validatePushEndpoint,
  validatePushSubscriptionInput,
} from '@/lib/domain/push';
import { NOTIFICATION_KINDS } from '@/lib/domain/social';

describe('buildPushMessage', () => {
  const now = new Date('2026-12-14T12:00:00.000Z');

  it('builds messages for all 11 notification kinds with safe URLs and grouping tags', () => {
    const cases = [
      {
        kind: 'round_opened' as const,
        payload: {
          round_id: 'r-1',
          round_number: 6,
          group_id: 'g-1',
          group_name: 'Domingo de Disco',
          album_title: 'Transa',
        },
        expectedBody: 'Rodada 6 aberta em Domingo de Disco: Transa',
        expectedUrl: '/grupos/g-1/rodadas/6?avaliar=1',
        expectedTag: 'round:r-1',
      },
      {
        kind: 'your_turn_to_pick' as const,
        payload: {
          round_id: 'r-2',
          round_number: 7,
          group_id: 'g-1',
          group_name: 'Domingo de Disco',
        },
        expectedBody: 'Sua vez de escolher o disco em Domingo de Disco',
        expectedUrl: '/grupos/g-1/rodadas/7',
        expectedTag: 'round:r-2',
      },
      {
        kind: 'pick_deadline_soon' as const,
        payload: {
          round_id: 'r-2',
          round_number: 7,
          group_id: 'g-1',
          group_name: 'Domingo de Disco',
          picker_deadline: '2026-12-14T18:10:00.000Z', // ~6h
        },
        expectedBody: 'Faltam 6h para escolher o disco da Rodada 7 em Domingo de Disco',
        expectedUrl: '/grupos/g-1/rodadas/7',
        expectedTag: 'round:r-2',
      },
      {
        kind: 'round_closing_soon' as const,
        payload: {
          round_id: 'r-4',
          round_number: 4,
          group_id: 'g-1',
          group_name: 'Domingo de Disco',
          album_title: 'Acabou Chorare',
          closes_at: '2026-12-14T15:00:00.000Z', // 3h
        },
        expectedBody: 'Últimas 3 horas para avaliar Acabou Chorare no grupo Domingo de Disco',
        expectedUrl: '/grupos/g-1/rodadas/4?avaliar=1',
        expectedTag: 'round:r-4',
      },
      {
        kind: 'round_revealed' as const,
        payload: {
          round_id: 'r-4',
          round_number: 4,
          group_id: 'g-1',
          group_name: 'Domingo de Disco',
          album_title: 'Acabou Chorare',
        },
        expectedBody: 'Notas reveladas na Rodada 4 em Domingo de Disco: Acabou Chorare',
        expectedUrl: '/grupos/g-1/rodadas/4',
        expectedTag: 'round:r-4',
      },
      {
        kind: 'new_follower' as const,
        payload: {
          actor_id: 'u-1',
          actor_display_name: 'Nina',
          actor_username: 'nina',
        },
        expectedBody: 'Nina começou a seguir você',
        expectedUrl: '/u/nina',
        expectedTag: 'follow:u-1',
      },
      {
        kind: 'reaction' as const,
        payload: {
          actor_display_name: 'Nina',
          reaction_kind: 'fogo',
          other_actors_count: 0,
          album_title: 'Blonde',
          album_id: 'alb-1',
          group_id: 'g-1',
          review_id: 'rev-1',
          round_number: 2,
        },
        expectedBody: 'Nina reagiu com 🔥 à sua nota de Blonde',
        expectedUrl: '/grupos/g-1/rodadas/2#review-rev-1',
        expectedTag: 'reaction:rev-1',
      },
      {
        kind: 'comment' as const,
        payload: {
          actor_display_name: 'Bia',
          album_title: 'BRAT',
          is_review_author: true,
          group_id: 'g-2',
          album_id: 'alb-2',
          review_id: 'rev-2',
        },
        expectedBody: 'Bia comentou na sua avaliação de BRAT',
        expectedUrl: '/album/alb-2?grupo=g-2#conversa-rev-2',
        expectedTag: 'comment:rev-2',
      },
      {
        kind: 'weekly_retro' as const,
        payload: {
          iso_week: '2026-W50',
          review_count: 4,
        },
        expectedBody: 'Sua retrospectiva da semana chegou: 4 discos avaliados',
        expectedUrl: '/retrospectiva?periodo=semana',
        expectedTag: 'weekly_retro:2026-W50',
      },
      {
        kind: 'group_album_tag' as const,
        payload: {
          actor_display_name: 'Léo',
          album_title: 'GNX',
          group_id: 'g-1',
          album_id: 'alb-5',
        },
        expectedBody: 'Léo acha que você vai gostar de GNX',
        expectedUrl: '/grupos/g-1?aba=indicacoes',
        expectedTag: 'group_album_tag:g-1:alb-5',
      },
      {
        kind: 'review_mention' as const,
        payload: {
          actor_display_name: 'Léo',
          album_title: 'Brat',
          album_id: 'alb-6',
          review_id: 'rev-6',
        },
        expectedBody: 'Léo citou você numa review de Brat',
        expectedUrl: '/album/alb-6#review-rev-6',
        expectedTag: 'review_mention:rev-6',
      },
    ];

    expect(new Set(cases.map((c) => c.kind))).toEqual(new Set(NOTIFICATION_KINDS));

    for (const item of cases) {
      const msg = buildPushMessage(item.kind, item.payload, now);
      expect(msg.title.length).toBeGreaterThan(0);
      expect(msg.body).toBe(item.expectedBody);
      expect(msg.url).toBe(item.expectedUrl);
      expect(msg.tag).toBe(item.expectedTag);
      expect(msg.url.startsWith('/')).toBe(true);
    }
  });

  describe('round_closing_soon reminder stages', () => {
    const base = {
      round_id: 'r-4',
      round_number: 4,
      group_id: 'g-1',
      group_name: 'Vinil Club',
      album_title: 'Clube da Esquina',
    };
    const hoursFromNow = (hours: number) =>
      new Date(now.getTime() + hours * 60 * 60 * 1000).toISOString();
    const build = (
      extra: Record<string, unknown>,
      locale: 'pt-BR' | 'en' = 'pt-BR',
      at: Date = now,
    ) => buildPushMessage('round_closing_soon', { ...base, ...extra }, at, locale);

    it('mid: counts the days left, plural in pt-BR and en', () => {
      expect(build({ reminder_stage: 'mid', closes_at: hoursFromNow(72) }).body).toBe(
        'Restam 3 dias para você avaliar Clube da Esquina no grupo Vinil Club',
      );
      expect(build({ reminder_stage: 'mid', closes_at: hoursFromNow(15 * 24) }).body).toBe(
        'Restam 15 dias para você avaliar Clube da Esquina no grupo Vinil Club',
      );
      expect(build({ reminder_stage: 'mid', closes_at: hoursFromNow(72) }, 'en').body).toBe(
        '3 days left to rate Clube da Esquina in Vinil Club',
      );
    });

    it('mid: a late delivery that rounds to 1 day uses the singular', () => {
      expect(build({ reminder_stage: 'mid', closes_at: hoursFromNow(20) }).body).toBe(
        'Resta 1 dia para você avaliar Clube da Esquina no grupo Vinil Club',
      );
      expect(build({ reminder_stage: 'mid', closes_at: hoursFromNow(20) }, 'en').body).toBe(
        '1 day left to rate Clube da Esquina in Vinil Club',
      );
    });

    it('48h: "só N dias" with days rounded from the time left', () => {
      expect(build({ reminder_stage: '48h', closes_at: hoursFromNow(48) }).body).toBe(
        'Restam só 2 dias para você avaliar Clube da Esquina no grupo Vinil Club',
      );
      expect(build({ reminder_stage: '48h', closes_at: hoursFromNow(47.75) }).body).toBe(
        'Restam só 2 dias para você avaliar Clube da Esquina no grupo Vinil Club',
      );
      expect(build({ reminder_stage: '48h', closes_at: hoursFromNow(47.75) }, 'en').body).toBe(
        'Only 2 days left to rate Clube da Esquina in Vinil Club',
      );
    });

    it('24h: singular "1 dia" / "1 day", including 23h45 that must not round to 25h or 0', () => {
      expect(build({ reminder_stage: '24h', closes_at: hoursFromNow(24) }).body).toBe(
        'Resta só 1 dia para você avaliar Clube da Esquina no grupo Vinil Club',
      );
      expect(build({ reminder_stage: '24h', closes_at: hoursFromNow(23.75) }).body).toBe(
        'Resta só 1 dia para você avaliar Clube da Esquina no grupo Vinil Club',
      );
      expect(build({ reminder_stage: '24h', closes_at: hoursFromNow(23.75) }, 'en').body).toBe(
        'Only 1 day left to rate Clube da Esquina in Vinil Club',
      );
    });

    it('3h: "Últimas N horas" with hours rounded, minimum 1 and singular wording', () => {
      expect(build({ reminder_stage: '3h', closes_at: hoursFromNow(3) }).body).toBe(
        'Últimas 3 horas para avaliar Clube da Esquina no grupo Vinil Club',
      );
      expect(build({ reminder_stage: '3h', closes_at: hoursFromNow(2.4) }, 'en').body).toBe(
        'Last 2 hours to rate Clube da Esquina in Vinil Club',
      );
      expect(build({ reminder_stage: '3h', closes_at: hoursFromNow(1.2) }).body).toBe(
        'Última hora para avaliar Clube da Esquina no grupo Vinil Club',
      );
      expect(build({ reminder_stage: '3h', closes_at: hoursFromNow(0.4) }).body).toBe(
        'Última hora para avaliar Clube da Esquina no grupo Vinil Club',
      );
      expect(build({ reminder_stage: '3h', closes_at: hoursFromNow(0.4) }, 'en').body).toBe(
        'Last hour to rate Clube da Esquina in Vinil Club',
      );
    });

    it('uses a stage-specific wording even when the stage disagrees with the time left', () => {
      // Late delivery: a 24h row that only reaches the device with 10h left still says "1 dia".
      expect(build({ reminder_stage: '24h', closes_at: hoursFromNow(10) }).body).toBe(
        'Resta só 1 dia para você avaliar Clube da Esquina no grupo Vinil Club',
      );
    });

    it('without a stage (old rows) picks by time left: under 20h hours, otherwise days', () => {
      expect(build({ closes_at: hoursFromNow(19.5) }).body).toBe(
        'Últimas 20 horas para avaliar Clube da Esquina no grupo Vinil Club',
      );
      expect(build({ closes_at: hoursFromNow(3) }, 'en').body).toBe(
        'Last 3 hours to rate Clube da Esquina in Vinil Club',
      );
      expect(build({ closes_at: hoursFromNow(20) }).body).toBe(
        'Resta só 1 dia para você avaliar Clube da Esquina no grupo Vinil Club',
      );
      expect(build({ closes_at: hoursFromNow(24) }, 'en').body).toBe(
        'Only 1 day left to rate Clube da Esquina in Vinil Club',
      );
      expect(build({ closes_at: hoursFromNow(48) }).body).toBe(
        'Restam só 2 dias para você avaliar Clube da Esquina no grupo Vinil Club',
      );
    });

    it('treats an unknown stage like a missing one', () => {
      expect(build({ reminder_stage: '72h', closes_at: hoursFromNow(48) }).body).toBe(
        'Restam só 2 dias para você avaliar Clube da Esquina no grupo Vinil Club',
      );
    });

    it('falls back to "o disco da rodada" / "this round\'s album" without an album title', () => {
      const noAlbum = { album_title: undefined };
      expect(build({ ...noAlbum, reminder_stage: '48h', closes_at: hoursFromNow(48) }).body).toBe(
        'Restam só 2 dias para você avaliar o disco da rodada no grupo Vinil Club',
      );
      expect(
        build({ album_title: '   ', reminder_stage: '3h', closes_at: hoursFromNow(3) }, 'en').body,
      ).toBe("Last 3 hours to rate this round's album in Vinil Club");
    });

    it('uses the existing group fallback without a group name', () => {
      expect(
        build({ group_name: undefined, reminder_stage: 'mid', closes_at: hoursFromNow(96) }).body,
      ).toBe('Restam 4 dias para você avaliar Clube da Esquina no grupo seu grupo');
      expect(
        build({ group_name: undefined, reminder_stage: 'mid', closes_at: hoursFromNow(96) }, 'en')
          .body,
      ).toBe('4 days left to rate Clube da Esquina in your group');
    });

    it('keeps the generic "fecha em breve" copy when closes_at is past, missing or invalid', () => {
      const expected = 'Rodada 4 em Vinil Club fecha em breve: falta sua nota em Clube da Esquina';
      expect(build({ reminder_stage: '3h', closes_at: '2026-12-14T11:59:00.000Z' }).body).toBe(
        expected,
      );
      expect(build({ reminder_stage: '3h', closes_at: hoursFromNow(0) }).body).toBe(expected);
      expect(build({ reminder_stage: '3h' }).body).toBe(expected);
      expect(build({ reminder_stage: '3h', closes_at: 'not-a-date' }).body).toBe(expected);
      expect(build({ reminder_stage: '3h' }, 'en').body).toBe(
        'Round 4 in Vinil Club closes soon: your score for Clube da Esquina is still missing',
      );
    });

    it('keeps the title and a per-round tag across every stage so each reminder replaces the last', () => {
      const stages = [
        ['mid', 96],
        ['48h', 48],
        ['24h', 24],
        ['3h', 3],
      ] as const;
      const messages = stages.map(([stage, hours]) =>
        build({ reminder_stage: stage, closes_at: hoursFromNow(hours) }),
      );
      for (const message of messages) {
        expect(message.title).toBe('Rodada fechando');
        expect(message.tag).toBe('round:r-4');
        expect(message.url).toBe('/grupos/g-1/rodadas/4?avaliar=1');
      }
      expect(new Set(messages.map((message) => message.body)).size).toBe(stages.length);
      expect(build({ reminder_stage: '3h', closes_at: hoursFromNow(3) }, 'en').title).toBe(
        'Round closing soon',
      );
    });
  });

  it('formats pick_deadline_soon remaining time across <1h, 1h, and expired fallback', () => {
    const base = {
      round_id: 'r-9',
      round_number: 9,
      group_id: 'g-1',
      group_name: 'Vinil Club',
    };

    const underOneHour = buildPushMessage(
      'pick_deadline_soon',
      { ...base, picker_deadline: '2026-12-14T12:20:00.000Z' },
      now,
    );
    expect(underOneHour.body).toBe(
      'Falta menos de 1h para escolher o disco da Rodada 9 em Vinil Club',
    );

    const oneHour = buildPushMessage(
      'pick_deadline_soon',
      { ...base, picker_deadline: '2026-12-14T13:05:00.000Z' },
      now,
    );
    expect(oneHour.body).toBe('Falta 1h para escolher o disco da Rodada 9 em Vinil Club');

    const expired = buildPushMessage(
      'pick_deadline_soon',
      { ...base, picker_deadline: '2026-12-14T10:00:00.000Z' },
      now,
    );
    expect(expired.body).toBe('Falta pouco para escolher o disco da Rodada 9 em Vinil Club');
  });

  it('handles missing or malformed payloads safely for every kind', () => {
    for (const kind of NOTIFICATION_KINDS) {
      for (const badPayload of [null, undefined, {}, 'raw', 42, []]) {
        const msg = buildPushMessage(kind, badPayload, now);
        expect(msg.title.length).toBeGreaterThan(0);
        expect(msg.body.length).toBeGreaterThan(0);
        expect(msg.url.startsWith('/')).toBe(true);
        expect(msg.url.startsWith('//')).toBe(false);
        expect(msg.tag.length).toBeGreaterThan(0);
      }
    }
  });

  it('builds a safe test push message', () => {
    const testMsg = buildTestPushMessage();
    expect(testMsg.title).toBe('Lado B');
    expect(testMsg.url).toBe('/perfil/editar#notificacoes');
    expect(testMsg.body.toLowerCase()).not.toContain('push');
    expect(testMsg.body.toLowerCase()).not.toContain('vapid');

    const enTestMsg = buildTestPushMessage('en');
    expect(enTestMsg.title).toBe('Lado B');
    expect(enTestMsg.body).toBe('All set! You will receive alerts on this device.');
    expect(enTestMsg.url).toBe('/perfil/editar#notificacoes');
  });

  it('builds English messages for all 9 notification kinds when recipient locale is en', () => {
    const enRoundOpened = buildPushMessage(
      'round_opened',
      {
        round_id: 'r-1',
        round_number: 6,
        group_id: 'g-1',
        group_name: 'Sunday Vinyl',
        album_title: 'Transa',
      },
      now,
      'en',
    );
    expect(enRoundOpened.title).toBe('New round');
    expect(enRoundOpened.body).toBe('Round 6 is open in Sunday Vinyl: Transa');

    const enClosingSoon = buildPushMessage(
      'round_closing_soon',
      {
        round_id: 'r-4',
        round_number: 4,
        group_id: 'g-1',
        group_name: 'Sunday Vinyl',
        album_title: 'Acabou Chorare',
        closes_at: '2026-12-14T15:00:00.000Z',
      },
      now,
      'en',
    );
    expect(enClosingSoon.title).toBe('Round closing soon');
    expect(enClosingSoon.body).toBe('Last 3 hours to rate Acabou Chorare in Sunday Vinyl');

    const enReaction = buildPushMessage(
      'reaction',
      {
        actor_display_name: 'Nina',
        reaction_kind: 'fogo',
        other_actors_count: 2,
        album_title: 'Blonde',
      },
      now,
      'en',
    );
    expect(enReaction.title).toBe('New reaction');
    expect(enReaction.body).toBe('Nina and 2 others reacted to your score for Blonde');

    const enWeekly = buildPushMessage(
      'weekly_retro',
      { iso_week: '2026-W50', review_count: 1 },
      now,
      'en',
    );
    expect(enWeekly.title).toBe('Weekly recap');
    expect(enWeekly.body).toBe('Your weekly recap is ready: 1 album rated');

    const enGroupTag = buildPushMessage(
      'group_album_tag',
      { actor_display_name: 'Léo', album_title: 'GNX', group_id: 'g-1', album_id: 'alb-1' },
      now,
      'en',
    );
    expect(enGroupTag.title).toBe('Recommendation for you');
    expect(enGroupTag.body).toBe('Léo thinks you’ll like GNX');

    const enReviewMention = buildPushMessage(
      'review_mention',
      { actor_display_name: 'Léo', album_title: 'Brat', album_id: 'alb-2', review_id: 'rev-2' },
      now,
      'en',
    );
    expect(enReviewMention.title).toBe('Review mention');
    expect(enReviewMention.body).toBe('Léo mentioned you in a review of Brat');
  });
});

describe('sanitizePushUrl', () => {
  it('allows relative paths and rejects external, protocol-relative, or malformed URLs', () => {
    expect(sanitizePushUrl('/grupos/123/rodadas/4')).toBe('/grupos/123/rodadas/4');
    expect(sanitizePushUrl('/album/1?grupo=2#review-3')).toBe('/album/1?grupo=2#review-3');
    expect(sanitizePushUrl('https://evil.example/phish')).toBe('/notificacoes');
    expect(sanitizePushUrl('//evil.example/phish')).toBe('/notificacoes');
    expect(sanitizePushUrl('javascript:alert(1)')).toBe('/notificacoes');
    expect(sanitizePushUrl('/foo\\bar')).toBe('/notificacoes');
    expect(sanitizePushUrl('/foo\nbar')).toBe('/notificacoes');
    expect(sanitizePushUrl('')).toBe('/notificacoes');
    expect(sanitizePushUrl(null)).toBe('/notificacoes');
  });
});

describe('push urgency and preferences metadata', () => {
  it('marks time-sensitive round kinds as high urgency and the rest as normal', () => {
    expect(getPushUrgency('your_turn_to_pick')).toBe('high');
    expect(getPushUrgency('round_closing_soon')).toBe('high');
    expect(getPushUrgency('round_revealed')).toBe('high');

    expect(getPushUrgency('round_opened')).toBe('normal');
    expect(getPushUrgency('pick_deadline_soon')).toBe('normal');
    expect(getPushUrgency('new_follower')).toBe('normal');
    expect(getPushUrgency('reaction')).toBe('normal');
    expect(getPushUrgency('comment')).toBe('normal');
    expect(getPushUrgency('group_album_tag')).toBe('normal');
    expect(getPushUrgency('review_mention')).toBe('normal');
    expect(getPushUrgency('weekly_retro')).toBe('normal');
  });

  it('describes every round_closing_soon reminder in the push preference toggle', () => {
    const description = (locale?: 'en') =>
      getPushKindOptions(locale).find((option) => option.kind === 'round_closing_soon')
        ?.description;
    expect(description()).toBe(
      'Lembretes se faltar a sua nota: na metade do prazo, 2 dias, 1 dia e 3 horas antes de fechar.',
    );
    expect(description('en')).toBe(
      'Reminders if your score is missing: halfway through the window, 2 days, 1 day and 3 hours before it closes.',
    );
  });

  it('offers one push option per notification kind, in NOTIFICATION_KINDS order', () => {
    const options = getPushKindOptions('pt-BR');
    expect(options).toHaveLength(NOTIFICATION_KINDS.length);
    expect(new Set(options.map((o) => o.kind))).toEqual(new Set(NOTIFICATION_KINDS));
    expect(options.map((o) => o.kind)).toEqual([...NOTIFICATION_KINDS]);

    const groups = getPushKindGroups('pt-BR');
    expect(groups.map((g) => ({ id: g.id, kinds: g.options.map((o) => o.kind) }))).toEqual([
      {
        id: 'rodadas',
        kinds: [
          'round_opened',
          'your_turn_to_pick',
          'pick_deadline_soon',
          'round_closing_soon',
          'round_revealed',
        ],
      },
      {
        id: 'social',
        kinds: ['new_follower', 'reaction', 'comment', 'group_album_tag', 'review_mention'],
      },
      {
        id: 'resumo',
        kinds: ['weekly_retro'],
      },
    ]);
  });

  it('covers all 11 notification kinds in PUSH_KIND_OPTIONS and groups without technical jargon', () => {
    expect(PUSH_KIND_OPTIONS).toHaveLength(NOTIFICATION_KINDS.length);
    expect(new Set(PUSH_KIND_OPTIONS.map((o) => o.kind))).toEqual(new Set(NOTIFICATION_KINDS));

    const groupedKinds = PUSH_KIND_GROUPS.flatMap((g) => g.options.map((o) => o.kind));
    expect(new Set(groupedKinds)).toEqual(new Set(NOTIFICATION_KINDS));
    expect(PUSH_KIND_GROUPS.map((g) => g.title)).toEqual(['Rodadas', 'Social', 'Resumo semanal']);

    for (const option of PUSH_KIND_OPTIONS) {
      expect(option.label.toLowerCase()).not.toContain('push');
      expect(option.label.toLowerCase()).not.toContain('vapid');
      expect(option.description.toLowerCase()).not.toContain('push');
      expect(option.description.toLowerCase()).not.toContain('vapid');
    }
  });

  it('checks isPushKindEnabled with default-on semantics', () => {
    expect(isPushKindEnabled('reaction', null)).toBe(true);
    expect(isPushKindEnabled('reaction', [])).toBe(true);
    expect(isPushKindEnabled('reaction', ['comment'])).toBe(true);
    expect(isPushKindEnabled('reaction', ['reaction'])).toBe(false);
  });
});

describe('push action payload validations', () => {
  const validSub = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-token-1234567890',
    keys: {
      p256dh:
        'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
      auth: 'tBHItJI5svbpez7KI4CCXg',
    },
    userAgent: 'Mozilla/5.0 Test Browser',
  };

  it('accepts valid HTTPS subscription and truncates long userAgent', () => {
    const ok = validatePushSubscriptionInput(validSub);
    expect(ok).toEqual({
      ok: true,
      value: {
        endpoint: validSub.endpoint,
        p256dh: validSub.keys.p256dh,
        auth: validSub.keys.auth,
        userAgent: validSub.userAgent,
      },
    });

    const longUa = validatePushSubscriptionInput({
      ...validSub,
      userAgent: 'x'.repeat(700),
    });
    expect(longUa.ok).toBe(true);
    if (longUa.ok) {
      expect(longUa.value.userAgent).toHaveLength(512);
    }
  });

  it('rejects non-HTTPS endpoints, whitespace, and malformed or short keys', () => {
    expect(
      validatePushSubscriptionInput({
        ...validSub,
        endpoint: 'http://fcm.googleapis.com/fcm/send/insecure',
      }).ok,
    ).toBe(false);

    expect(
      validatePushSubscriptionInput({
        ...validSub,
        endpoint: 'https://example.com/has space',
      }).ok,
    ).toBe(false);

    expect(
      validatePushSubscriptionInput({
        ...validSub,
        keys: { ...validSub.keys, p256dh: 'too-short' },
      }).ok,
    ).toBe(false);

    expect(
      validatePushSubscriptionInput({
        ...validSub,
        keys: { ...validSub.keys, auth: 'short' },
      }).ok,
    ).toBe(false);

    expect(
      validatePushSubscriptionInput({
        ...validSub,
        keys: { ...validSub.keys, p256dh: 'invalid chars !@#$%^&*()_+1234567890' },
      }).ok,
    ).toBe(false);

    expect(validatePushEndpoint('not-a-url').ok).toBe(false);
    expect(validatePushEndpoint('https://push.example.test/sub/abc').ok).toBe(false);
    expect(validatePushEndpoint('https://fcm.googleapis.com.evil.test/fcm/send/abc').ok).toBe(
      false,
    );
    expect(validatePushEndpoint('https://fcm.googleapis.com:8443/fcm/send/abc').ok).toBe(false);
    expect(validatePushEndpoint('https://web.push.apple.com/QGx-abc').ok).toBe(true);
    expect(validatePushEndpoint('https://wns2-bn3p.notify.windows.com/w/?token=abc').ok).toBe(true);
    expect(validatePushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc').ok).toBe(
      true,
    );
  });

  it('validates and deduplicates disabled notification kinds', () => {
    expect(validateDisabledKinds(['reaction', 'comment', 'reaction'])).toEqual({
      ok: true,
      value: ['reaction', 'comment'],
    });
    expect(validateDisabledKinds([])).toEqual({ ok: true, value: [] });
    expect(validateDisabledKinds(['unknown_kind']).ok).toBe(false);
    expect(validateDisabledKinds('reaction').ok).toBe(false);
  });
});
