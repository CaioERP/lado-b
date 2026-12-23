import { beforeEach, describe, expect, it, vi } from 'vitest';

const createClient = vi.fn();
const importAndQueueDeezerAlbum = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/i18n/server', () => ({ getLocale: async () => 'pt-BR' }));
vi.mock('@/lib/supabase/server', () => ({ createClient: () => createClient() }));
vi.mock('@/lib/catalog/queue-deezer-album', () => ({
  importAndQueueDeezerAlbum: (...args: unknown[]) => importAndQueueDeezerAlbum(...args),
}));

import { addDeezerAlbumToQueueAction, toggleListenQueueAction } from './queue';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const ALBUM_ID = '44444444-4444-4444-8444-444444444444';

/** Fake client whose first insert hits an existing row; records the writes in order. */
function makeSupabase(reviewCreatedAt: string | null) {
  const writes: string[] = [];
  const from = (table: string) => {
    let op = 'select';
    const run = () => {
      if (op === 'select') {
        const data =
          table === 'listen_queue'
            ? { added_at: '2026-01-10T00:00:00Z' }
            : reviewCreatedAt && { created_at: reviewCreatedAt };
        return Promise.resolve({ data, error: null });
      }
      writes.push(op);
      return Promise.resolve({ error: writes.length === 1 ? { code: '23505' } : null });
    };
    const query = {
      select: () => query,
      insert: () => ((op = 'insert'), query),
      delete: () => ((op = 'delete'), query),
      eq: () => query,
      maybeSingle: run,
      then: (onFulfilled: (value: unknown) => unknown) => run().then(onFulfilled),
    };
    return query;
  };
  createClient.mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: USER_ID } }, error: null }) },
    from,
  });
  return writes;
}

describe('toggleListenQueueAction with an album already in the queue', () => {
  beforeEach(() => createClient.mockReset());

  it.each([
    ['not rated', null],
    ['rated before it was added', '2026-01-01T00:00:00Z'],
  ])('keeps the existing row when %s', async (_label, reviewCreatedAt) => {
    const writes = makeSupabase(reviewCreatedAt);
    expect(await toggleListenQueueAction(ALBUM_ID, true)).toEqual({ ok: true, inQueue: true });
    expect(writes).toEqual(['insert']);
  });

  it('replaces a hidden legacy row (rated after it was added)', async () => {
    const writes = makeSupabase('2026-01-20T00:00:00Z');
    expect(await toggleListenQueueAction(ALBUM_ID, true)).toEqual({ ok: true, inQueue: true });
    expect(writes).toEqual(['insert', 'delete', 'insert']);
  });
});

describe('addDeezerAlbumToQueueAction', () => {
  beforeEach(() => {
    createClient.mockReset();
    importAndQueueDeezerAlbum.mockReset();
  });

  it('rejects invalid deezer album ids before hitting Supabase', async () => {
    expect(await addDeezerAlbumToQueueAction(-5)).toEqual({
      ok: false,
      error: expect.any(String),
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('imports and queues a Deezer album without recommended_by', async () => {
    createClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: USER_ID } }, error: null }) },
    });
    importAndQueueDeezerAlbum.mockResolvedValue({
      ok: true,
      albumId: ALBUM_ID,
      added: true,
    });

    expect(await addDeezerAlbumToQueueAction(302127)).toEqual({ ok: true, albumId: ALBUM_ID });
    expect(importAndQueueDeezerAlbum).toHaveBeenCalledWith(expect.anything(), {
      userId: USER_ID,
      deezerAlbumId: 302127,
    });
  });
});
