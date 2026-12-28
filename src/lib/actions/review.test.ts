import { beforeEach, describe, expect, it, vi } from 'vitest';

const revalidatePath = vi.fn();
const createClient = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock('@/lib/i18n/server', () => ({ getLocale: async () => 'pt-BR' }));
vi.mock('@/lib/supabase/server', () => ({ createClient: () => createClient() }));

import { saveReviewAction } from './review';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const ALBUM_ID = '44444444-4444-4444-8444-444444444444';
const REVIEW_ID = '55555555-5555-4555-8555-555555555555';

interface QueryState {
  table: string;
  op: 'select' | 'upsert' | 'delete' | 'insert';
  filters: Record<string, unknown>;
}

interface FakeOptions {
  /** Whether the viewer already rated the album. */
  existingReview: boolean;
  /** Make the "already rated?" lookup fail. */
  lookupFails?: boolean;
  /** Make the queue delete fail. */
  queueDeleteFails?: boolean;
  /** Make the review upsert fail. */
  upsertFails?: boolean;
}

function makeSupabase(options: FakeOptions) {
  const queries: QueryState[] = [];

  const resolve = (state: QueryState) => {
    if (state.table === 'reviews' && state.op === 'select') {
      if (options.lookupFails) {
        return { data: null, error: { message: 'boom' } };
      }
      return { data: options.existingReview ? { id: REVIEW_ID } : null, error: null };
    }
    if (state.table === 'reviews' && state.op === 'upsert') {
      if (options.upsertFails) {
        return { data: null, error: { code: 'XX000', message: 'boom' } };
      }
      return { data: { id: REVIEW_ID }, error: null };
    }
    if (state.table === 'listen_queue' && state.op === 'delete') {
      return { data: null, error: options.queueDeleteFails ? { message: 'boom' } : null };
    }
    return { data: [], error: null };
  };

  const from = (table: string) => {
    const state: QueryState = { table, op: 'select', filters: {} };
    const run = () => {
      queries.push({ ...state, filters: { ...state.filters } });
      return Promise.resolve(resolve(state));
    };
    const query = {
      select: () => query,
      upsert: () => {
        state.op = 'upsert';
        return query;
      },
      delete: () => {
        state.op = 'delete';
        return query;
      },
      insert: () => {
        state.op = 'insert';
        return query;
      },
      eq: (key: string, value: unknown) => {
        state.filters[key] = value;
        return query;
      },
      in: () => query,
      single: () => run(),
      maybeSingle: () => run(),
      then: (onFulfilled: (value: unknown) => unknown) => run().then(onFulfilled),
    };
    return query;
  };

  createClient.mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: USER_ID } }, error: null }) },
    from,
  });

  return { queries };
}

const input = {
  albumId: ALBUM_ID,
  score: 9,
  body: '',
  favoriteTrackId: null,
  tags: [],
  isEditing: false,
};

function queueDeletes(queries: QueryState[]) {
  return queries.filter((query) => query.table === 'listen_queue' && query.op === 'delete');
}

describe('saveReviewAction and the listen queue', () => {
  beforeEach(() => {
    revalidatePath.mockReset();
    createClient.mockReset();
  });

  it('removes the album from the viewer queue on the first rating', async () => {
    const { queries } = makeSupabase({ existingReview: false });

    const result = await saveReviewAction(input);

    expect(result.ok).toBe(true);
    expect(queueDeletes(queries)).toEqual([
      {
        table: 'listen_queue',
        op: 'delete',
        filters: { user_id: USER_ID, album_id: ALBUM_ID },
      },
    ]);
  });

  it('keeps the queue when an existing rating is edited', async () => {
    const { queries } = makeSupabase({ existingReview: true });

    const result = await saveReviewAction({ ...input, isEditing: true });

    expect(result.ok).toBe(true);
    expect(queueDeletes(queries)).toHaveLength(0);
  });

  it('does not trust the client isEditing flag', async () => {
    const { queries } = makeSupabase({ existingReview: false });
    await saveReviewAction({ ...input, isEditing: true });
    expect(queueDeletes(queries)).toHaveLength(1);

    const second = makeSupabase({ existingReview: true });
    await saveReviewAction({ ...input, isEditing: false });
    expect(queueDeletes(second.queries)).toHaveLength(0);
  });

  it('keeps the queue when the "already rated?" lookup fails', async () => {
    const { queries } = makeSupabase({ existingReview: false, lookupFails: true });

    const result = await saveReviewAction(input);

    expect(result.ok).toBe(true);
    expect(queueDeletes(queries)).toHaveLength(0);
  });

  it('keeps the queue when the rating itself fails to save', async () => {
    const { queries } = makeSupabase({ existingReview: false, upsertFails: true });

    const result = await saveReviewAction(input);

    expect(result.ok).toBe(false);
    expect(queueDeletes(queries)).toHaveLength(0);
  });

  it('still reports the rating as saved when removing from the queue fails', async () => {
    const { queries } = makeSupabase({ existingReview: false, queueDeleteFails: true });

    const result = await saveReviewAction(input);

    expect(result.ok).toBe(true);
    expect(queueDeletes(queries)).toHaveLength(1);
  });
});
