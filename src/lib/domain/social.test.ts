import { describe, expect, it } from 'vitest';
import {
  buildReviewConversationAnchor,
  COMMENT_BODY_MAX_LENGTH,
  emptyReactionSummaries,
  formatCommentCountLabel,
  formatPolemicaSpread,
  formatReactionPeople,
  getNotificationTimeGroup,
  getReactionDefinition,
  getReactionLabel,
  groupNotificationsByTime,
  isValidNotificationKind,
  isValidReactionKind,
  NOTIFICATION_KINDS,
  pickPolemicaOutlier,
  REACTION_KINDS,
  REACTIONS,
  renderNotification,
  toggleReactionSummary,
  validateCommentBody,
  type ReactionPerson,
} from '@/lib/domain/social';

describe('reaction constants', () => {
  it('defines 12 fixed reactions mirrored by the DB check constraint', () => {
    expect(REACTION_KINDS).toEqual([
      'fogo',
      'coracao',
      'risada',
      'concordo',
      'discordo',
      'aplauso',
      'pirei',
      'chorei',
      'duvida',
      'olhos',
      'sono',
      'joia',
    ]);
    expect(REACTIONS).toHaveLength(12);
    expect(new Set(REACTIONS.map((item) => item.emoji)).size).toBe(12);

    for (const kind of REACTION_KINDS) {
      expect(isValidReactionKind(kind)).toBe(true);
      const def = getReactionDefinition(kind);
      expect(def.kind).toBe(kind);
      expect(def.emoji.length).toBeGreaterThan(0);
      expect(def.label.length).toBeGreaterThan(0);

      const ptLabel = getReactionLabel(kind, 'pt-BR');
      const enLabel = getReactionLabel(kind, 'en');
      expect(ptLabel.trim().length).toBeGreaterThan(0);
      expect(enLabel.trim().length).toBeGreaterThan(0);
      expect(ptLabel).not.toBe(enLabel);
    }

    expect(isValidReactionKind('invalido')).toBe(false);
    expect(isValidReactionKind('')).toBe(false);
  });
});

describe('reaction summaries and people formatting', () => {
  function makePerson(id: string, displayName: string): ReactionPerson {
    return {
      id,
      username: displayName.toLowerCase().replace(/\s+/g, '_'),
      displayName,
      avatarUrl: null,
      avatarColor: '#B9A6FF',
    };
  }

  const viewer = makePerson('u-viewer', 'Rafa');
  const nina = makePerson('u-nina', 'Nina');
  const leo = makePerson('u-leo', 'Léo');

  it('builds empty summaries for all 12 reaction kinds in order', () => {
    const empty = emptyReactionSummaries();
    expect(empty).toHaveLength(12);
    expect(empty.map((item) => item.kind)).toEqual([...REACTION_KINDS]);
    for (const item of empty) {
      expect(item.count).toBe(0);
      expect(item.reactedByViewer).toBe(false);
      expect(item.people).toEqual([]);
    }
  });

  it('toggles viewer reaction on and off cleanly, returning to original state', () => {
    const initial = emptyReactionSummaries().map((item) =>
      item.kind === 'fogo' ? { ...item, count: 1, reactedByViewer: false, people: [nina] } : item,
    );

    const added = toggleReactionSummary(initial, 'fogo', viewer);
    const addedFogo = added.find((item) => item.kind === 'fogo');
    expect(addedFogo).toEqual({
      kind: 'fogo',
      count: 2,
      reactedByViewer: true,
      people: [nina, viewer],
    });
    expect(added.find((item) => item.kind === 'coracao')).toEqual({
      kind: 'coracao',
      count: 0,
      reactedByViewer: false,
      people: [],
    });

    const undone = toggleReactionSummary(added, 'fogo', viewer);
    expect(undone).toEqual(initial);
  });

  it('formats empty, 1, 2, viewer-first, and 9 names in pt-BR and en', () => {
    expect(formatReactionPeople([], viewer.id, 'pt-BR')).toBe('');
    expect(formatReactionPeople([], viewer.id, 'en')).toBe('');

    expect(formatReactionPeople([viewer], viewer.id, 'pt-BR')).toBe('Você');
    expect(formatReactionPeople([viewer], viewer.id, 'en')).toBe('You');
    expect(formatReactionPeople([nina], viewer.id, 'pt-BR')).toBe('Nina');
    expect(formatReactionPeople([nina], viewer.id, 'en')).toBe('Nina');

    expect(formatReactionPeople([nina, viewer], viewer.id, 'pt-BR')).toBe('Você e Nina');
    expect(formatReactionPeople([nina, viewer], viewer.id, 'en')).toBe('You and Nina');
    expect(formatReactionPeople([nina, leo], viewer.id, 'pt-BR')).toBe('Nina e Léo');
    expect(formatReactionPeople([nina, leo], viewer.id, 'en')).toBe('Nina and Léo');

    const ninePeople = [
      makePerson('u1', 'Ana'),
      makePerson('u2', 'Bia'),
      makePerson('u3', 'Caio'),
      makePerson('u4', 'Davi'),
      viewer,
      makePerson('u5', 'Eva'),
      makePerson('u6', 'Fabi'),
      makePerson('u7', 'Gui'),
      makePerson('u8', 'Hugo'),
    ];
    expect(formatReactionPeople(ninePeople, viewer.id, 'pt-BR')).toBe(
      'Você, Ana, Bia, Caio, Davi, Eva, Fabi, Gui e mais 1',
    );
    expect(formatReactionPeople(ninePeople, viewer.id, 'en')).toBe(
      'You, Ana, Bia, Caio, Davi, Eva, Fabi, Gui and 1 more',
    );
  });
});

describe('comment validation and formatting', () => {
  it('trims valid comments and enforces 1..1000 chars', () => {
    expect(validateCommentBody('  Disco absurdo!  ')).toEqual({
      ok: true,
      value: 'Disco absurdo!',
    });

    expect(validateCommentBody('')).toEqual({
      ok: false,
      error: 'Escreva um comentário antes de enviar.',
    });
    expect(validateCommentBody('   \n\t  ')).toEqual({
      ok: false,
      error: 'Escreva um comentário antes de enviar.',
    });

    const atLimit = 'a'.repeat(COMMENT_BODY_MAX_LENGTH);
    expect(validateCommentBody(atLimit)).toEqual({ ok: true, value: atLimit });

    const overLimit = 'a'.repeat(COMMENT_BODY_MAX_LENGTH + 1);
    const overResult = validateCommentBody(overLimit);
    expect(overResult.ok).toBe(false);
  });

  it('formats comment counts and polêmica spread', () => {
    expect(formatCommentCountLabel(0)).toBe('Comentar');
    expect(formatCommentCountLabel(1)).toBe('1 comentário');
    expect(formatCommentCountLabel(4)).toBe('4 comentários');

    expect(formatPolemicaSpread(3.0, 9.5)).toBe('as notas vão de 3.0 a 9.5');
    expect(formatPolemicaSpread(3.5, 10)).toBe('as notas vão de 3.5 a 10');
  });

  it('picks the biggest outlier rater for the polêmica badge', () => {
    const minRater = { userId: 'u1', username: 'leo', displayName: 'Léo' };
    const maxRater = { userId: 'u2', username: 'bia', displayName: 'Bia' };

    // Min is further below mean (8.6 - 5.0 = 3.6 vs 9.5 - 8.6 = 0.9) -> minRater
    expect(
      pickPolemicaOutlier({ meanScore: 8.6, minScore: 5.0, maxScore: 9.5, minRater, maxRater }),
    ).toEqual(minRater);

    // Max is further above mean (9.5 - 6.33 = 3.17 vs 6.33 - 3.5 = 2.83) -> maxRater
    expect(
      pickPolemicaOutlier({
        meanScore: 6.333,
        minScore: 3.5,
        maxScore: 9.5,
        minRater,
        maxRater,
      }),
    ).toEqual(maxRater);

    // Exact tie prefers minRater
    expect(
      pickPolemicaOutlier({ meanScore: 6.5, minScore: 4.0, maxScore: 9.0, minRater, maxRater }),
    ).toEqual(minRater);
  });
});

describe('notification rendering (pt-BR)', () => {
  it('validates all 11 notification kinds', () => {
    expect(NOTIFICATION_KINDS).toHaveLength(11);
    for (const kind of NOTIFICATION_KINDS) {
      expect(isValidNotificationKind(kind)).toBe(true);
    }
    expect(isValidNotificationKind('unknown')).toBe(false);
  });

  it('renders weekly_retro with own review count and link to /retrospectiva?periodo=semana', () => {
    const plural = renderNotification('weekly_retro', {
      iso_week: '2026-W49',
      review_count: 3,
      average_score: 8.7,
    });
    expect(plural.text).toBe('Sua retrospectiva da semana chegou: 3 discos avaliados');
    expect(plural.href).toBe('/retrospectiva?periodo=semana');
    expect(plural.iconKind).toBe('retro');

    const singular = renderNotification('weekly_retro', {
      iso_week: '2026-W49',
      review_count: 1,
    });
    expect(singular.text).toBe('Sua retrospectiva da semana chegou: 1 disco avaliado');
    expect(singular.href).toBe('/retrospectiva?periodo=semana');

    const fallback = renderNotification('weekly_retro', {});
    expect(fallback.text).toBe('Sua retrospectiva da semana está pronta');
    expect(fallback.href).toBe('/retrospectiva?periodo=semana');
  });

  it('renders round_opened with group, round number, album title, and direct rating round link', () => {
    const rendered = renderNotification('round_opened', {
      round_number: 6,
      group_id: 'g-1',
      group_name: 'Domingo de Disco',
      album_title: 'Transa',
    });

    expect(rendered.text).toBe('Rodada 6 aberta em Domingo de Disco: Transa');
    expect(rendered.href).toBe('/grupos/g-1/rodadas/6?avaliar=1');
    expect(rendered.iconKind).toBe('round');

    const fallback = renderNotification('round_opened', {
      group_id: 'g-1',
      group_name: 'Domingo de Disco',
    });
    expect(fallback.href).toBe('/grupos/g-1');
  });

  it('renders your_turn_to_pick with group name and round link', () => {
    const rendered = renderNotification('your_turn_to_pick', {
      round_number: 6,
      group_id: 'g-1',
      group_name: 'Domingo de Disco',
    });

    expect(rendered.text).toBe('Sua vez de escolher o disco em Domingo de Disco');
    expect(rendered.href).toBe('/grupos/g-1/rodadas/6');
    expect(rendered.iconKind).toBe('pick');
  });

  it('renders pick_deadline_soon and round_closing_soon', () => {
    const pickSoon = renderNotification('pick_deadline_soon', {
      round_number: 6,
      group_id: 'g-1',
      group_name: 'Domingo de Disco',
    });
    expect(pickSoon.text).toBe('Falta pouco para escolher o disco da Rodada 6 em Domingo de Disco');
    expect(pickSoon.href).toBe('/grupos/g-1/rodadas/6');
    expect(pickSoon.iconKind).toBe('clock');

    const closeSoon = renderNotification('round_closing_soon', {
      round_number: 5,
      group_id: 'g-1',
      group_name: 'Domingo de Disco',
      album_title: 'Acabou Chorare',
    });
    expect(closeSoon.text).toBe(
      'Rodada 5 em Domingo de Disco fecha em breve: falta sua nota em Acabou Chorare',
    );
    expect(closeSoon.href).toBe('/grupos/g-1/rodadas/5?avaliar=1');
    expect(closeSoon.iconKind).toBe('clock');
  });

  it('renders round_closing_soon by reminder stage with the time left until closes_at', () => {
    const now = new Date('2026-12-14T12:00:00.000Z');
    const at = (hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString();
    const payload = {
      round_number: 5,
      group_id: 'g-1',
      group_name: 'Domingo de Disco',
      album_title: 'Acabou Chorare',
    };
    const render = (extra: Record<string, unknown>, locale: 'pt-BR' | 'en' = 'pt-BR') =>
      renderNotification('round_closing_soon', { ...payload, ...extra }, locale, now);

    expect(render({ reminder_stage: 'mid', closes_at: at(120) }).text).toBe(
      'Restam 5 dias para você avaliar Acabou Chorare no grupo Domingo de Disco',
    );
    expect(render({ reminder_stage: '48h', closes_at: at(48) }).text).toBe(
      'Restam só 2 dias para você avaliar Acabou Chorare no grupo Domingo de Disco',
    );
    expect(render({ reminder_stage: '24h', closes_at: at(24) }).text).toBe(
      'Resta só 1 dia para você avaliar Acabou Chorare no grupo Domingo de Disco',
    );
    expect(render({ reminder_stage: '3h', closes_at: at(3) }).text).toBe(
      'Últimas 3 horas para avaliar Acabou Chorare no grupo Domingo de Disco',
    );
    expect(render({ reminder_stage: '3h', closes_at: at(0.5) }).text).toBe(
      'Última hora para avaliar Acabou Chorare no grupo Domingo de Disco',
    );

    expect(render({ reminder_stage: 'mid', closes_at: at(120) }, 'en').text).toBe(
      '5 days left to rate Acabou Chorare in Domingo de Disco',
    );
    expect(render({ reminder_stage: '24h', closes_at: at(24) }, 'en').text).toBe(
      'Only 1 day left to rate Acabou Chorare in Domingo de Disco',
    );
    expect(render({ reminder_stage: '3h', closes_at: at(3) }, 'en').text).toBe(
      'Last 3 hours to rate Acabou Chorare in Domingo de Disco',
    );

    // Old rows without a stage: hours wording under 20h, days wording otherwise.
    expect(render({ closes_at: at(6) }).text).toBe(
      'Últimas 6 horas para avaliar Acabou Chorare no grupo Domingo de Disco',
    );
    expect(render({ closes_at: at(24) }).text).toBe(
      'Resta só 1 dia para você avaliar Acabou Chorare no grupo Domingo de Disco',
    );

    // Missing album title, and the href still opens the rating sheet.
    const noAlbum = render({ album_title: undefined, reminder_stage: '48h', closes_at: at(48) });
    expect(noAlbum.text).toBe(
      'Restam só 2 dias para você avaliar o disco da rodada no grupo Domingo de Disco',
    );
    expect(noAlbum.href).toBe('/grupos/g-1/rodadas/5?avaliar=1');

    // Already closed: generic fallback.
    expect(render({ reminder_stage: '3h', closes_at: at(-1) }).text).toBe(
      'Rodada 5 em Domingo de Disco fecha em breve: falta sua nota em Acabou Chorare',
    );
  });

  it('renders round_revealed without any scores', () => {
    const rendered = renderNotification('round_revealed', {
      round_number: 5,
      group_id: 'g-1',
      group_name: 'Domingo de Disco',
      album_title: 'Acabou Chorare',
    });

    expect(rendered.text).toBe('Notas reveladas na Rodada 5 em Domingo de Disco: Acabou Chorare');
    expect(rendered.href).toBe('/grupos/g-1/rodadas/5');
    expect(rendered.iconKind).toBe('reveal');
  });

  it('renders new_follower linking to actor profile', () => {
    const rendered = renderNotification('new_follower', {
      actor_display_name: 'Nina',
      actor_username: 'nina',
    });

    expect(rendered.text).toBe('Nina começou a seguir você');
    expect(rendered.href).toBe('/u/nina');
    expect(rendered.iconKind).toBe('follow');
  });

  it('renders reaction (single and aggregated) and links to round or album+group', () => {
    const singleOnRound = renderNotification('reaction', {
      actor_display_name: 'Nina',
      reaction_kind: 'fogo',
      other_actors_count: 0,
      album_title: 'Blonde',
      album_id: 'alb-1',
      group_id: 'g-1',
      review_id: 'rev-1',
      round_number: 2,
    });
    expect(singleOnRound.text).toBe('Nina reagiu com 🔥 à sua nota de Blonde');
    expect(singleOnRound.href).toBe('/grupos/g-1/rodadas/2#review-rev-1');

    const aggregatedOne = renderNotification('reaction', {
      actor_display_name: 'Bia',
      reaction_kind: 'coracao',
      other_actors_count: 1,
      album_title: 'Blonde',
      album_id: 'alb-1',
      group_id: 'g-2',
      review_id: 'rev-1',
    });
    expect(aggregatedOne.text).toBe('Bia e mais 1 pessoa reagiram à sua nota de Blonde');
    expect(aggregatedOne.href).toBe('/album/alb-1?grupo=g-2#review-rev-1');

    const aggregatedMany = renderNotification('reaction', {
      actor_display_name: 'Léo',
      reaction_kind: 'risada',
      other_actors_count: 3,
      album_title: 'BRAT',
      album_id: 'alb-2',
      group_id: 'g-1',
      review_id: 'rev-2',
    });
    expect(aggregatedMany.text).toBe('Léo e mais 3 pessoas reagiram à sua nota de BRAT');
  });

  it('renders comment for review author vs earlier commenter', () => {
    const toAuthor = renderNotification('comment', {
      actor_display_name: 'Nina',
      album_title: 'Blonde',
      is_review_author: true,
      review_author_display_name: 'Rafa',
      group_id: 'g-1',
      album_id: 'alb-1',
      review_id: 'rev-1',
      round_number: 2,
    });
    expect(toAuthor.text).toBe('Nina comentou na sua avaliação de Blonde');
    expect(toAuthor.href).toBe('/grupos/g-1/rodadas/2#conversa-rev-1');

    const toThreadPeer = renderNotification('comment', {
      actor_display_name: 'Bia',
      album_title: 'Blonde',
      is_review_author: false,
      review_author_display_name: 'Rafa',
      group_id: 'g-2',
      album_id: 'alb-1',
      review_id: 'rev-1',
    });
    expect(toThreadPeer.text).toBe('Bia também comentou na avaliação de Rafa sobre Blonde');
    expect(toThreadPeer.href).toBe('/album/alb-1?grupo=g-2#conversa-rev-1');
    expect(buildReviewConversationAnchor('rev-1')).toBe('conversa-rev-1');
  });

  it('renders group_album_tag in pt-BR and en linking to Indicações tab', () => {
    const pt = renderNotification('group_album_tag', {
      actor_display_name: 'Léo',
      album_title: 'GNX',
      group_id: 'g-1',
      album_id: 'alb-1',
    });
    expect(pt.text).toBe('Léo acha que você vai gostar de GNX');
    expect(pt.href).toBe('/grupos/g-1?aba=indicacoes');
    expect(pt.iconKind).toBe('tag');

    const en = renderNotification(
      'group_album_tag',
      {
        actor_display_name: 'Léo',
        album_title: 'GNX',
        group_id: 'g-1',
        album_id: 'alb-1',
      },
      'en',
    );
    expect(en.text).toBe('Léo thinks you’ll like GNX');
    expect(en.href).toBe('/grupos/g-1?aba=indicacoes');
  });

  it('renders review_mention in pt-BR and en linking to review on album page', () => {
    const pt = renderNotification('review_mention', {
      actor_display_name: 'Léo',
      album_title: 'Brat',
      album_id: 'alb-9',
      review_id: 'rev-9',
    });
    expect(pt.text).toBe('Léo citou você numa review de Brat');
    expect(pt.href).toBe('/album/alb-9#review-rev-9');
    expect(pt.iconKind).toBe('mention');

    const en = renderNotification(
      'review_mention',
      {
        actor_display_name: 'Léo',
        album_title: 'Brat',
        album_id: 'alb-9',
        review_id: 'rev-9',
      },
      'en',
    );
    expect(en.text).toBe('Léo mentioned you in a review of Brat');
    expect(en.href).toBe('/album/alb-9#review-rev-9');
  });
});

describe('notification time grouping (Hoje / Esta semana / Antes)', () => {
  const now = new Date(2026, 11, 13, 15, 0, 0); // Dec 13, 2026 15:00 local

  it('classifies timestamps into hoje, esta_semana, and antes', () => {
    const todayMorning = new Date(2026, 11, 13, 0, 5, 0).toISOString();
    const yesterday = new Date(2026, 11, 12, 23, 55, 0).toISOString();
    const sixDaysAgo = new Date(2026, 11, 7, 1, 0, 0).toISOString();
    const sevenDaysAgo = new Date(2026, 11, 6, 23, 59, 0).toISOString();

    expect(getNotificationTimeGroup(todayMorning, now)).toBe('hoje');
    expect(getNotificationTimeGroup(yesterday, now)).toBe('esta_semana');
    expect(getNotificationTimeGroup(sixDaysAgo, now)).toBe('esta_semana');
    expect(getNotificationTimeGroup(sevenDaysAgo, now)).toBe('antes');
    expect(getNotificationTimeGroup('not-a-date', now)).toBe('antes');
  });

  it('groups items in Hoje -> Esta semana -> Antes order and omits empty sections', () => {
    const items = [
      { id: '1', createdAt: new Date(2026, 11, 13, 10, 0, 0).toISOString() },
      { id: '2', createdAt: new Date(2026, 11, 2, 10, 0, 0).toISOString() },
    ];

    const sections = groupNotificationsByTime(items, now);
    expect(sections.map((s) => s.label)).toEqual(['Hoje', 'Antes']);
    expect(sections[0]?.items.map((i) => i.id)).toEqual(['1']);
    expect(sections[1]?.items.map((i) => i.id)).toEqual(['2']);

    const enSections = groupNotificationsByTime(items, now, 'en');
    expect(enSections.map((s) => s.label)).toEqual(['Today', 'Earlier']);
  });

  it('formats reactions, comments, and polêmica spread in English', () => {
    expect(getReactionLabel('fogo', 'en')).toBe('Fire');
    expect(getReactionLabel('coracao', 'en')).toBe('Love');
    expect(getReactionLabel('concordo', 'en')).toBe('Agree');
    expect(validateCommentBody('', 'en')).toEqual({
      ok: false,
      error: 'Write a comment before sending.',
    });
    expect(formatCommentCountLabel(0, 'en')).toBe('Comment');
    expect(formatCommentCountLabel(1, 'en')).toBe('1 comment');
    expect(formatCommentCountLabel(3, 'en')).toBe('3 comments');
    expect(formatPolemicaSpread(3.5, 9.5, 'en')).toBe('scores range from 3.5 to 9.5');
  });
});
