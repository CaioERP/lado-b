import { describe, expect, it } from 'vitest';
import {
  applyDisplayTextEdit,
  canDeliverReviewMentionNotification,
  detectActiveMentionTrigger,
  diffMentionedUserIds,
  extractReviewMentionIds,
  formatReviewMentionToken,
  insertMentionInDoc,
  isMissingRelationError,
  mergeMentionAlbumSuggestions,
  parseRawToEditorDoc,
  parseReviewMentions,
  rankMentionUserCandidates,
  sanitizeReviewMentionsWithValidTargets,
  serializeEditorDoc,
  stripReviewMentionsToPlainText,
} from '@/lib/domain/mentions';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const ALBUM_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ALBUM_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('formatReviewMentionToken & parseReviewMentions', () => {
  it('keeps plain text without tokens untouched', () => {
    const raw = 'Disco absurdo, me lembrou @leo e #1 do ano!';
    expect(parseReviewMentions(raw)).toEqual([{ kind: 'text', text: raw }]);
    expect(stripReviewMentionsToPlainText(raw)).toBe(raw);
  });

  it('round-trips user, local album, and deezer album tokens', () => {
    const userToken = formatReviewMentionToken({ kind: 'user', userId: USER_A, label: 'Léo' });
    const albumToken = formatReviewMentionToken({
      kind: 'album',
      albumId: ALBUM_A,
      label: 'Clube da Esquina',
    });
    const deezerToken = formatReviewMentionToken({
      kind: 'deezer',
      deezerId: 302127,
      label: 'Rodeo',
    });

    const raw = `Acho que ${userToken} vai gostar; lembra ${albumToken} e ${deezerToken}.`;
    const segments = parseReviewMentions(raw);

    expect(segments).toEqual([
      { kind: 'text', text: 'Acho que ' },
      {
        kind: 'mention',
        token: { kind: 'user', userId: USER_A, label: 'Léo' },
        raw: userToken,
      },
      { kind: 'text', text: ' vai gostar; lembra ' },
      {
        kind: 'mention',
        token: { kind: 'album', albumId: ALBUM_A, label: 'Clube da Esquina' },
        raw: albumToken,
      },
      { kind: 'text', text: ' e ' },
      {
        kind: 'mention',
        token: { kind: 'deezer', deezerId: 302127, label: 'Rodeo' },
        raw: deezerToken,
      },
      { kind: 'text', text: '.' },
    ]);

    expect(stripReviewMentionsToPlainText(raw)).toBe(
      'Acho que Léo vai gostar; lembra Clube da Esquina e Rodeo.',
    );
  });

  it('escapes and unescapes brackets and backslashes inside album titles', () => {
    const token = formatReviewMentionToken({
      kind: 'deezer',
      deezerId: 999,
      label: 'OK Computer [Deluxe \\ Remaster]',
    });
    const segments = parseReviewMentions(`Ouve ${token} agora`);
    expect(segments).toHaveLength(3);
    expect(segments[1]).toMatchObject({
      kind: 'mention',
      token: {
        kind: 'deezer',
        deezerId: 999,
        label: 'OK Computer [Deluxe \\ Remaster]',
      },
    });
    expect(stripReviewMentionsToPlainText(`Ouve ${token} agora`)).toBe(
      'Ouve OK Computer [Deluxe \\ Remaster] agora',
    );
  });

  it('ignores malformed tokens with invalid UUIDs or non-numeric deezer ids', () => {
    const raw = 'Teste @[Bad](user:not-a-uuid) e #[Bad](album:123) e #[Bad](deezer:0)';
    expect(parseReviewMentions(raw)).toEqual([{ kind: 'text', text: raw }]);
  });

  it('fails fast on unterminated labels with long backslash runs (no catastrophic backtracking)', () => {
    const backslashes = '\\'.repeat(5000);
    const raw = `@[${backslashes} e #[${backslashes}`;
    const startedAt = performance.now();
    expect(parseReviewMentions(raw)).toEqual([{ kind: 'text', text: raw }]);
    expect(extractReviewMentionIds([raw])).toEqual({ userIds: [], albumIds: [], deezerIds: [] });
    expect(performance.now() - startedAt).toBeLessThan(200);
  });
});

describe('extractReviewMentionIds & sanitizeReviewMentionsWithValidTargets', () => {
  it('extracts deduplicated user, album, and deezer IDs across multiple bodies', () => {
    const body1 = `Oi @[Léo](user:${USER_A}) ouve #[Rodeo](album:${ALBUM_A}) e #[GNX](deezer:555)`;
    const body2 = `Oi @[Léo](user:${USER_A}) e @[Nina](user:${USER_B}) em #[GNX](deezer:555)`;

    expect(extractReviewMentionIds([body1, null, undefined, body2])).toEqual({
      userIds: [USER_A, USER_B],
      albumIds: [ALBUM_A],
      deezerIds: [555],
    });
  });

  it('downgrades nonexistent user/album IDs to plain text and upgrades imported deezer IDs', () => {
    const raw = `Falei com @[Léo](user:${USER_A}) e @[Fantasma](user:${USER_B}) sobre #[Ok](album:${ALBUM_A}), #[Sumido](album:${ALBUM_B}) e #[Importado](deezer:42).`;

    const result = sanitizeReviewMentionsWithValidTargets(
      raw,
      new Set([USER_A]),
      new Set([ALBUM_A]),
      new Map([[42, ALBUM_A]]),
    );

    expect(result.mentionedUserIds).toEqual([USER_A]);
    expect(result.body).toBe(
      `Falei com @[Léo](user:${USER_A}) e Fantasma sobre #[Ok](album:${ALBUM_A}), Sumido e #[Importado](album:${ALBUM_A}).`,
    );
  });
});

describe('EditorMentionDoc (display <-> raw mapping)', () => {
  it('converts raw tokens to clean display text without raw markup and serializes back', () => {
    const raw = `Me lembrou #[Rodeo](deezer:302127) e @[Léo](user:${USER_A}) vai curtir`;
    const doc = parseRawToEditorDoc(raw);

    expect(doc.displayText).toBe('Me lembrou Rodeo e @Léo vai curtir');
    expect(doc.displayText).not.toContain('](');
    expect(doc.spans).toHaveLength(2);
    expect(serializeEditorDoc(doc)).toBe(raw);
  });

  it('shifts spans when typing before or after them, and drops a span if edited inside', () => {
    const raw = `Lembra #[Rodeo](deezer:302127) e @[Léo](user:${USER_A})!`;
    const doc0 = parseRawToEditorDoc(raw);
    expect(doc0.displayText).toBe('Lembra Rodeo e @Léo!');

    // Insert prefix before first span
    const doc1 = applyDisplayTextEdit(doc0, 'Muito! Lembra Rodeo e @Léo!');
    expect(doc1.spans).toHaveLength(2);
    expect(serializeEditorDoc(doc1)).toBe(
      `Muito! Lembra #[Rodeo](deezer:302127) e @[Léo](user:${USER_A})!`,
    );

    // Edit inside the first span ("Rodeo" -> "Rode") drops only the first span, keeps the second
    const doc2 = applyDisplayTextEdit(doc1, 'Muito! Lembra Rode e @Léo!');
    expect(doc2.spans).toHaveLength(1);
    expect(serializeEditorDoc(doc2)).toBe(`Muito! Lembra Rode e @[Léo](user:${USER_A})!`);
  });

  it('inserts a mention at cursor or replaces an active #/@ trigger range', () => {
    const doc0 = parseRawToEditorDoc('Me lembrou #rod');
    const inserted = insertMentionInDoc(doc0, 11, 15, {
      kind: 'deezer',
      deezerId: 302127,
      label: 'Rodeo',
    });

    expect(inserted.doc.displayText).toBe('Me lembrou Rodeo ');
    expect(inserted.nextCursor).toBe('Me lembrou Rodeo '.length);
    expect(serializeEditorDoc(inserted.doc)).toBe('Me lembrou #[Rodeo](deezer:302127) ');

    // Inserting before punctuation does not add an extra space
    const doc1 = parseRawToEditorDoc('Acho que @le.');
    const inserted2 = insertMentionInDoc(doc1, 9, 12, {
      kind: 'user',
      userId: USER_A,
      label: 'Léo',
    });
    expect(inserted2.doc.displayText).toBe('Acho que @Léo.');
    expect(serializeEditorDoc(inserted2.doc)).toBe(`Acho que @[Léo](user:${USER_A}).`);
  });
});

describe('detectActiveMentionTrigger', () => {
  it('detects @ and # triggers at start of text or after whitespace/punctuation', () => {
    expect(detectActiveMentionTrigger('@le', 3, [])).toEqual({
      trigger: '@',
      start: 0,
      end: 3,
      query: 'le',
    });

    expect(detectActiveMentionTrigger('lembrou #rod', 12, [])).toEqual({
      trigger: '#',
      start: 8,
      end: 12,
      query: 'rod',
    });

    expect(detectActiveMentionTrigger('(#', 2, [])).toEqual({
      trigger: '#',
      start: 1,
      end: 2,
      query: '',
    });
  });

  it('dismisses trigger on space or inside emails or inside an existing mention span', () => {
    expect(detectActiveMentionTrigger('oi @leo ', 8, [])).toBeNull();
    expect(detectActiveMentionTrigger('email@teste.com', 10, [])).toBeNull();

    const doc = parseRawToEditorDoc(`oi @[Léo](user:${USER_A})`);
    expect(detectActiveMentionTrigger(doc.displayText, doc.displayText.length, doc.spans)).toBeNull();
  });
});

describe('rankMentionUserCandidates & mergeMentionAlbumSuggestions', () => {
  it('prioritizes following and group members before other profiles', () => {
    const ranked = rankMentionUserCandidates(
      [
        {
          id: 'u-other',
          username: 'leo',
          displayName: 'Leo Outro',
          avatarUrl: null,
          avatarColor: '#111',
        },
        {
          id: 'u-group',
          username: 'leogrupo',
          displayName: 'Léo Grupo',
          avatarUrl: null,
          avatarColor: '#222',
        },
        {
          id: 'u-follow',
          username: 'leoseguido',
          displayName: 'Léo Seguido',
          avatarUrl: null,
          avatarColor: '#333',
        },
      ],
      new Set(['u-follow']),
      new Set(['u-group', 'u-follow']),
      'leo',
    );

    expect(ranked.map((u) => [u.id, u.relation])).toEqual([
      ['u-follow', 'both'],
      ['u-group', 'group'],
      ['u-other', 'other'],
    ]);
  });

  it('deduplicates local and deezer albums by deezerId, preserving local albumId', () => {
    const merged = mergeMentionAlbumSuggestions(
      [
        {
          albumId: ALBUM_A,
          deezerId: 100,
          title: 'Rodeo',
          artist: 'Travis Scott',
          year: 2015,
          coverUrl: null,
        },
      ],
      [
        {
          albumId: null,
          deezerId: 100,
          title: 'Rodeo (Expanded)',
          artist: 'Travis Scott',
          year: 2015,
          coverUrl: 'https://img/rodeo.jpg',
        },
        {
          albumId: null,
          deezerId: 200,
          title: 'Astroworld',
          artist: 'Travis Scott',
          year: 2018,
          coverUrl: 'https://img/astro.jpg',
        },
      ],
    );

    expect(merged).toHaveLength(2);
    expect(merged[0]?.albumId).toBe(ALBUM_A);
    expect(merged[1]?.albumId).toBeNull();
    expect(merged[1]?.deezerId).toBe(200);
  });
});

describe('blind-round mention notification helpers', () => {
  it('blocks delivery for self, hidden blind-round reviews, or already notified mentions', () => {
    expect(
      canDeliverReviewMentionNotification({
        authorId: USER_A,
        mentionedUserId: USER_A,
        isReviewVisibleToTarget: true,
        alreadyNotified: false,
      }),
    ).toBe(false);

    expect(
      canDeliverReviewMentionNotification({
        authorId: USER_A,
        mentionedUserId: USER_B,
        isReviewVisibleToTarget: false,
        alreadyNotified: false,
      }),
    ).toBe(false);

    expect(
      canDeliverReviewMentionNotification({
        authorId: USER_A,
        mentionedUserId: USER_B,
        isReviewVisibleToTarget: true,
        alreadyNotified: true,
      }),
    ).toBe(false);

    expect(
      canDeliverReviewMentionNotification({
        authorId: USER_A,
        mentionedUserId: USER_B,
        isReviewVisibleToTarget: true,
        alreadyNotified: false,
      }),
    ).toBe(true);
  });

  it('diffs mentioned users on review edit so only newly added users are inserted and self is excluded', () => {
    const diff = diffMentionedUserIds([USER_A], [USER_A, USER_B, 'author-id'], 'author-id');
    expect(diff).toEqual({
      toInsert: [USER_B],
      toDelete: [],
    });

    const diffRemove = diffMentionedUserIds([USER_A, USER_B], [USER_B], 'author-id');
    expect(diffRemove).toEqual({
      toInsert: [],
      toDelete: [USER_A],
    });
  });

  it('detects missing-relation errors cleanly for unmigrated databases', () => {
    expect(isMissingRelationError({ code: '42P01', message: 'relation does not exist' })).toBe(
      true,
    );
    expect(
      isMissingRelationError({
        code: 'PGRST205',
        message: "Could not find the table 'public.group_album_tags' in the schema cache",
      }),
    ).toBe(true);
    expect(isMissingRelationError({ code: '42501', message: 'permission denied' })).toBe(false);
    expect(isMissingRelationError(null)).toBe(false);
  });
});
