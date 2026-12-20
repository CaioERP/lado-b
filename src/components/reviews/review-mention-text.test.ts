import { describe, expect, it } from 'vitest';
import { resolveMentionTokenLink } from '@/components/reviews/review-mention-text';
import type { ResolvedReviewMentions } from '@/lib/domain/mentions';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const MISSING_USER_ID = '22222222-2222-4222-8222-222222222222';
const ALBUM_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MISSING_ALBUM_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const resolved: ResolvedReviewMentions = {
  users: {
    [USER_ID]: { username: 'leo', displayName: 'Léo Silva' },
  },
  albums: {
    [ALBUM_ID]: { id: ALBUM_ID, title: 'Blonde' },
  },
  deezerAlbums: {
    999: { id: ALBUM_ID, title: 'Blonde' },
  },
};

describe('resolveMentionTokenLink', () => {
  it('links resolved users to /u/{username} with live display name and falls back if deleted', () => {
    expect(
      resolveMentionTokenLink({ kind: 'user', userId: USER_ID, label: 'Léo' }, resolved),
    ).toEqual({
      label: 'Léo Silva',
      href: '/u/leo',
      kind: 'user',
    });

    expect(
      resolveMentionTokenLink({ kind: 'user', userId: MISSING_USER_ID, label: 'Conta Apagada' }, resolved),
    ).toEqual({
      label: 'Conta Apagada',
      href: null,
      kind: 'user',
    });
  });

  it('links local and deezer albums, upgrades imported deezer ids, and falls back if removed', () => {
    expect(
      resolveMentionTokenLink({ kind: 'album', albumId: ALBUM_ID, label: 'Blonde' }, resolved),
    ).toEqual({
      label: 'Blonde',
      href: `/album/${ALBUM_ID}`,
      kind: 'album',
    });

    expect(
      resolveMentionTokenLink(
        { kind: 'album', albumId: MISSING_ALBUM_ID, label: 'Disco Removido' },
        resolved,
      ),
    ).toEqual({
      label: 'Disco Removido',
      href: null,
      kind: 'album',
    });

    expect(
      resolveMentionTokenLink({ kind: 'deezer', deezerId: 302127, label: 'Rodeo' }, resolved),
    ).toEqual({
      label: 'Rodeo',
      href: '/album/deezer/302127',
      kind: 'album',
    });

    expect(
      resolveMentionTokenLink({ kind: 'deezer', deezerId: 999, label: 'Blonde' }, resolved),
    ).toEqual({
      label: 'Blonde',
      href: `/album/${ALBUM_ID}`,
      kind: 'album',
    });
  });

  it('wraps album links with login redirect for signed-out visitors while keeping /u/ direct', () => {
    expect(
      resolveMentionTokenLink({ kind: 'album', albumId: ALBUM_ID, label: 'Blonde' }, resolved, true),
    ).toEqual({
      label: 'Blonde',
      href: `/login?next=${encodeURIComponent(`/album/${ALBUM_ID}`)}`,
      kind: 'album',
    });

    expect(
      resolveMentionTokenLink({ kind: 'user', userId: USER_ID, label: 'Léo' }, resolved, true),
    ).toEqual({
      label: 'Léo Silva',
      href: '/u/leo',
      kind: 'user',
    });
  });
});
