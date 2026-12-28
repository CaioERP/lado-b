import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>();
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T): T => {
      let value: unknown;
      let done = false;
      return ((...args: Parameters<T>) => {
        if (!done) {
          done = true;
          value = fn(...args);
        }
        return value;
      }) as T;
    },
  };
});

import type { Database } from '@/lib/supabase/database.types';
import { ensureGroupRoundsAdvanced } from './rounds';

const GROUP_A = '11111111-1111-4111-8111-111111111111';
const GROUP_B = '22222222-2222-4222-8222-222222222222';

describe('ensureGroupRoundsAdvanced', () => {
  it('calls advance_group_rounds at most once per group per request and skips invalid ids', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    const supabase = { rpc } as unknown as SupabaseClient<Database>;

    await Promise.all([
      ensureGroupRoundsAdvanced(supabase, GROUP_A),
      ensureGroupRoundsAdvanced(supabase, GROUP_A),
    ]);

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('advance_group_rounds', { group_id: GROUP_A });

    await ensureGroupRoundsAdvanced(supabase, GROUP_B);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenLastCalledWith('advance_group_rounds', { group_id: GROUP_B });

    await ensureGroupRoundsAdvanced(supabase, 'not-a-uuid');
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
