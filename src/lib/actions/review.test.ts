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

interface RpcCall {
  fn: string;
  args: Record<string, unknown>;
}

interface FakeOptions {
  /** Whether the DB reports this as the viewer's first rating on the album. */
  isFirst: boolean;
  /** Make the `save_review` RPC return an error. */
  rpcFails?: boolean;
  /** Make the `save_review` RPC return an empty result set. */
  rpcEmpty?: boolean;
  /** Make the queue delete fail. */
  queueDeleteFails?: boolean;
}

function makeSupabase(options: FakeOptions) {
  const queries: QueryState[] = [];
  const rpcCalls: RpcCall[] = [];

  const resolve = (state: QueryState) => {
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

  const rpc = (fn: string, args: Record<string, unknown>) => {
    rpcCalls.push({ fn, args });
    if (options.rpcFails) {
      return Promise.resolve({ data: null, error: { code: 'XX000', message: 'boom' } });
    }
    if (options.rpcEmpty) {
      return Promise.resolve({ data: [], error: null });
    }
    return Promise.resolve({
      data: [{ review_id: REVIEW_ID, is_first: options.isFirst }],
      error: null,
    });
  };

  createClient.mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: USER_ID } }, error: null }) },
    from,
    rpc,
  });

  return { queries, rpcCalls };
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
    const { queries, rpcCalls } = makeSupabase({ isFirst: true });

    const result = await saveReviewAction(input);

    expect(result).toMatchObject({ ok: true, reviewId: REVIEW_ID });
    expect(rpcCalls).toEqual([
      {
        fn: 'save_review',
        args: {
          p_album_id: ALBUM_ID,
          p_score: 9,
          p_body: undefined,
          p_favorite_track_id: undefined,
          p_tags: [],
        },
      },
    ]);
    expect(queueDeletes(queries)).toEqual([
      {
        table: 'listen_queue',
        op: 'delete',
        filters: { user_id: USER_ID, album_id: ALBUM_ID },
      },
    ]);
  });

  it('keeps the queue when an existing rating is edited', async () => {
    const { queries } = makeSupabase({ isFirst: false });

    const result = await saveReviewAction({ ...input, isEditing: true });

    expect(result.ok).toBe(true);
    expect(queueDeletes(queries)).toHaveLength(0);
  });

  it('does not trust the client isEditing flag', async () => {
    const { queries } = makeSupabase({ isFirst: true });
    await saveReviewAction({ ...input, isEditing: true });
    expect(queueDeletes(queries)).toHaveLength(1);

    const second = makeSupabase({ isFirst: false });
    await saveReviewAction({ ...input, isEditing: false });
    expect(queueDeletes(second.queries)).toHaveLength(0);
  });

  it('keeps the queue when the RPC returns no rows', async () => {
    const { queries } = makeSupabase({ isFirst: false, rpcEmpty: true });

    const result = await saveReviewAction(input);

    expect(result.ok).toBe(false);
    expect(queueDeletes(queries)).toHaveLength(0);
  });

  it('keeps the queue when the save_review RPC fails', async () => {
    const { queries } = makeSupabase({ isFirst: false, rpcFails: true });

    const result = await saveReviewAction(input);

    expect(result.ok).toBe(false);
    expect(queueDeletes(queries)).toHaveLength(0);
  });

  it('still reports the rating as saved when removing from the queue fails', async () => {
    const { queries } = makeSupabase({ isFirst: true, queueDeleteFails: true });

    const result = await saveReviewAction(input);

    expect(result.ok).toBe(true);
    expect(queueDeletes(queries)).toHaveLength(1);
  });

  it('omits empty optional review fields from the RPC call', async () => {
    const { rpcCalls } = makeSupabase({ isFirst: true });

    await saveReviewAction({
      albumId: ALBUM_ID,
      score: 8,
      body: '   ',
      favoriteTrackId: null,
      tags: [],
      isEditing: false,
    });

    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0]?.args.p_body).toBeUndefined();
    expect(rpcCalls[0]?.args.p_favorite_track_id).toBeUndefined();
  });
});
