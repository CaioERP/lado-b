import { beforeEach, describe, expect, it, vi } from 'vitest';

const createClient = vi.fn();
const revalidatePath = vi.fn();
const importAndQueueDeezerAlbum = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock('@/lib/i18n/server', () => ({ getLocale: async () => 'pt-BR' }));
vi.mock('@/lib/supabase/server', () => ({ createClient: () => createClient() }));
vi.mock('@/lib/catalog/queue-deezer-album', () => ({
  importAndQueueDeezerAlbum: (...args: unknown[]) => importAndQueueDeezerAlbum(...args),
}));

import { addDiscoveryAlbumToQueueAction, undoDiscoveryFeedbackAction } from './discovery';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const ALBUM_ID = '44444444-4444-4444-8444-444444444444';

describe('discovery actions (queue added flag & undo feedback)', () => {
  beforeEach(() => {
    createClient.mockReset();
    revalidatePath.mockReset();
    importAndQueueDeezerAlbum.mockReset();
  });

  it('forwards added: false when album was already visible in the queue', async () => {
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: null, error: null }),
    };
    createClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: USER_ID } }, error: null }) },
      from: () => query,
    });
    importAndQueueDeezerAlbum.mockResolvedValue({ ok: true, albumId: ALBUM_ID, added: false });

    expect(await addDiscoveryAlbumToQueueAction(12345)).toEqual({
      ok: true,
      albumId: ALBUM_ID,
      added: false,
    });
  });

  it('validates inputs and requires auth in undoDiscoveryFeedbackAction', async () => {
    expect(await undoDiscoveryFeedbackAction(-1, 'known')).toEqual({
      ok: false,
      error: 'Disco inválido.',
    });
    expect(await undoDiscoveryFeedbackAction(123, 'love' as 'known')).toEqual({
      ok: false,
      error: 'Ação inválida.',
    });

    createClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: null }, error: null }) },
    });
    expect(await undoDiscoveryFeedbackAction(123, 'known')).toEqual({
      ok: false,
      error: 'Entre na sua conta para salvar sua preferência.',
    });
  });

  it('deletes matching user+album+kind feedback and revalidates discovery paths', async () => {
    const eqCalls: Array<[string, unknown]> = [];
    const query = {
      delete: () => query,
      eq: (col: string, val: unknown) => {
        eqCalls.push([col, val]);
        return query;
      },
      then: (onFulfilled: (value: unknown) => unknown) =>
        Promise.resolve({ error: null }).then(onFulfilled),
    };
    createClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: USER_ID } }, error: null }) },
      from: (table: string) => {
        expect(table).toBe('discovery_feedback');
        return query;
      },
    });

    expect(await undoDiscoveryFeedbackAction(555, 'dislike')).toEqual({ ok: true });
    expect(eqCalls).toEqual([
      ['user_id', USER_ID],
      ['deezer_album_id', 555],
      ['kind', 'dislike'],
    ]);
    expect(revalidatePath).toHaveBeenCalledWith('/descobrir');
    expect(revalidatePath).toHaveBeenCalledWith('/');
  });
});
