import { beforeEach, describe, expect, it, vi } from 'vitest';

const createClient = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ createClient: () => createClient() }));

import { getTranslator } from '@/lib/i18n/messages';
import { getActionUser, requireActionUser } from './session';

describe('action session helpers', () => {
  beforeEach(() => {
    createClient.mockReset();
  });

  describe('getActionUser', () => {
    it('returns unavailable when createClient resolves null', async () => {
      createClient.mockResolvedValue(null);

      await expect(getActionUser()).resolves.toEqual({
        ok: false,
        reason: 'unavailable',
      });
    });

    it('returns unauthenticated when getUser resolves without a user', async () => {
      createClient.mockResolvedValue({
        auth: { getUser: async () => ({ data: { user: null }, error: null }) },
      });

      await expect(getActionUser()).resolves.toEqual({
        ok: false,
        reason: 'unauthenticated',
      });
    });

    it('returns unauthenticated when getUser returns an error', async () => {
      createClient.mockResolvedValue({
        auth: { getUser: async () => ({ data: { user: null }, error: { message: 'x' } }) },
      });

      await expect(getActionUser()).resolves.toEqual({
        ok: false,
        reason: 'unauthenticated',
      });
    });

    it('returns supabase and user when authenticated', async () => {
      const user = { id: 'user-1', email: 'nina@example.com' };
      const supabase = {
        auth: { getUser: async () => ({ data: { user }, error: null }) },
      };
      createClient.mockResolvedValue(supabase);

      await expect(getActionUser()).resolves.toEqual({
        ok: true,
        supabase,
        user,
      });
    });
  });

  describe('requireActionUser', () => {
    it('returns common.serviceUnavailable when createClient resolves null', async () => {
      createClient.mockResolvedValue(null);

      await expect(requireActionUser('pt-BR', 'expirou')).resolves.toEqual({
        ok: false,
        error: getTranslator('pt-BR', 'common')('serviceUnavailable'),
      });
    });

    it('returns sessionExpiredMessage when unauthenticated', async () => {
      createClient.mockResolvedValue({
        auth: { getUser: async () => ({ data: { user: null }, error: null }) },
      });

      await expect(requireActionUser('pt-BR', 'expirou')).resolves.toEqual({
        ok: false,
        error: 'expirou',
      });
    });

    it('returns supabase and user when authenticated', async () => {
      const user = { id: 'user-1' };
      const supabase = {
        auth: { getUser: async () => ({ data: { user }, error: null }) },
      };
      createClient.mockResolvedValue(supabase);

      await expect(requireActionUser('pt-BR', 'expirou')).resolves.toEqual({
        ok: true,
        supabase,
        user,
      });
    });
  });
});
