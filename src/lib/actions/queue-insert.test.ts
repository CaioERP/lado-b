import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import type { Database } from '@/lib/supabase/database.types';
import { insertListenQueueRow } from './queue-insert';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const ALBUM_ID = '44444444-4444-4444-8444-444444444444';

function makeMockSupabase(options: {
  insertErrors: Array<{ code: string } | null>;
  queueAddedAt?: string | null;
  reviewCreatedAt?: string | null;
}): SupabaseClient<Database> {
  let insertCount = 0;

  const from = (table: string) => {
    let op: 'select' | 'insert' | 'delete' = 'select';

    const run = () => {
      if (op === 'select') {
        const data =
          table === 'listen_queue'
            ? options.queueAddedAt
              ? { added_at: options.queueAddedAt }
              : null
            : options.reviewCreatedAt
              ? { created_at: options.reviewCreatedAt }
              : null;
        return Promise.resolve({ data, error: null });
      }
      if (op === 'delete') {
        return Promise.resolve({ error: null });
      }
      const error = options.insertErrors[insertCount] ?? null;
      insertCount += 1;
      return Promise.resolve({ error });
    };

    const query = {
      select: () => ((op = 'select'), query),
      insert: () => ((op = 'insert'), query),
      delete: () => ((op = 'delete'), query),
      eq: () => query,
      maybeSingle: run,
      then: (onFulfilled: (value: unknown) => unknown) => run().then(onFulfilled),
    };
    return query;
  };

  return { from } as unknown as SupabaseClient<Database>;
}

describe('insertListenQueueRow', () => {
  it('returns added: true on a fresh insert', async () => {
    const supabase = makeMockSupabase({ insertErrors: [null] });
    expect(await insertListenQueueRow(supabase, { userId: USER_ID, albumId: ALBUM_ID })).toEqual({
      ok: true,
      added: true,
    });
  });

  it('returns added: false when the album is already visible in the queue', async () => {
    const supabase = makeMockSupabase({
      insertErrors: [{ code: '23505' }],
      queueAddedAt: '2026-01-10T00:00:00Z',
      reviewCreatedAt: null,
    });
    expect(await insertListenQueueRow(supabase, { userId: USER_ID, albumId: ALBUM_ID })).toEqual({
      ok: true,
      added: false,
    });
  });

  it('returns added: true when replacing a hidden legacy row (rated after queued)', async () => {
    const supabase = makeMockSupabase({
      insertErrors: [{ code: '23505' }, null],
      queueAddedAt: '2026-01-10T00:00:00Z',
      reviewCreatedAt: '2026-01-20T00:00:00Z',
    });
    expect(await insertListenQueueRow(supabase, { userId: USER_ID, albumId: ALBUM_ID })).toEqual({
      ok: true,
      added: true,
    });
  });

  it('returns added: false on the race condition where the second insert hits 23505', async () => {
    const supabase = makeMockSupabase({
      insertErrors: [{ code: '23505' }, { code: '23505' }],
      queueAddedAt: '2026-01-10T00:00:00Z',
      reviewCreatedAt: '2026-01-20T00:00:00Z',
    });
    expect(await insertListenQueueRow(supabase, { userId: USER_ID, albumId: ALBUM_ID })).toEqual({
      ok: true,
      added: false,
    });
  });
});
