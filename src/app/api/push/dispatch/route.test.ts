import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const pushServerMocks = vi.hoisted(() => ({
  createPushAdminClient: vi.fn(),
  getVapidConfig: vi.fn(),
  sendWebPushToSubscriptions: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supabase/admin')>();
  return {
    ...actual,
    createPushAdminClient: pushServerMocks.createPushAdminClient,
  };
});

vi.mock('@/lib/push/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/push/server')>();
  return {
    ...actual,
    getVapidConfig: pushServerMocks.getVapidConfig,
    sendWebPushToSubscriptions: pushServerMocks.sendWebPushToSubscriptions,
  };
});

import { POST } from './route';

describe('POST /api/push/dispatch authentication and input validation', () => {
  const originalSecret = process.env.PUSH_DISPATCH_SECRET;

  beforeEach(() => {
    process.env.PUSH_DISPATCH_SECRET = 'test-dispatch-secret-value-123456';
  });

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.PUSH_DISPATCH_SECRET;
    } else {
      process.env.PUSH_DISPATCH_SECRET = originalSecret;
    }
  });

  function makeRequest(headers: Record<string, string>, body: string): NextRequest {
    return new NextRequest('http://127.0.0.1:3000/api/push/dispatch', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...headers,
      },
      body,
    });
  }

  it('returns 401 when Authorization header is missing', async () => {
    const res = await POST(
      makeRequest({}, JSON.stringify({ notification_id: '00000000-0000-0000-0000-000000000000' })),
    );
    expect(res.status).toBe(401);
  });

  it('returns 401 when Bearer secret is wrong', async () => {
    const res = await POST(
      makeRequest(
        { authorization: 'Bearer wrong-secret' },
        JSON.stringify({ notification_id: '00000000-0000-0000-0000-000000000000' }),
      ),
    );
    expect(res.status).toBe(401);
  });

  it('returns 401 when PUSH_DISPATCH_SECRET is unset', async () => {
    delete process.env.PUSH_DISPATCH_SECRET;
    const res = await POST(
      makeRequest(
        { authorization: 'Bearer anything' },
        JSON.stringify({ notification_id: '00000000-0000-0000-0000-000000000000' }),
      ),
    );
    expect(res.status).toBe(401);
  });

  it('returns 400 when Bearer secret matches but body JSON or notification_id is invalid', async () => {
    const invalidJson = await POST(
      makeRequest({ authorization: 'Bearer test-dispatch-secret-value-123456' }, '{bad-json'),
    );
    expect(invalidJson.status).toBe(400);

    const invalidUuid = await POST(
      makeRequest(
        { authorization: 'Bearer test-dispatch-secret-value-123456' },
        JSON.stringify({ notification_id: 'not-a-uuid' }),
      ),
    );
    expect(invalidUuid.status).toBe(400);
  });

  it('renders push notification in recipient profiles.locale (en and null -> pt-BR)', async () => {
    pushServerMocks.getVapidConfig.mockReturnValue({
      publicKey: 'pub',
      privateKey: 'priv',
      subject: 'mailto:test@example.com',
    });
    pushServerMocks.sendWebPushToSubscriptions.mockResolvedValue({
      sent: 1,
      failed: 0,
      succeededIds: ['sub-1'],
      expiredIds: [],
    });

    function createMockAdmin(profileLocale: string | null) {
      return {
        from(table: string) {
          if (table === 'notifications') {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: '11111111-1111-4111-8111-111111111111',
                      user_id: 'user-1',
                      kind: 'round_revealed',
                      payload: {
                        round_id: 'round-1',
                        round_number: 5,
                        group_id: 'group-1',
                        group_name: 'Club',
                        album_title: 'Transa',
                      },
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          if (table === 'push_preferences') {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { disabled_kinds: [] }, error: null }),
                }),
              }),
            };
          }
          if (table === 'push_subscriptions') {
            return {
              select: () => ({
                eq: async () => ({
                  data: [
                    {
                      id: 'sub-1',
                      endpoint: 'https://fcm.googleapis.com/fcm/send/token-123',
                      p256dh: 'p256dh',
                      auth: 'auth',
                    },
                  ],
                  error: null,
                }),
              }),
              update: () => ({
                in: async () => ({ error: null }),
              }),
              delete: () => ({
                in: async () => ({ error: null }),
              }),
            };
          }
          if (table === 'profiles') {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { locale: profileLocale }, error: null }),
                }),
              }),
            };
          }
          throw new Error(`Unexpected table: ${table}`);
        },
      };
    }

    // Recipient with locale = 'en'
    pushServerMocks.createPushAdminClient.mockReturnValue(createMockAdmin('en'));
    const enRes = await POST(
      makeRequest(
        { authorization: 'Bearer test-dispatch-secret-value-123456' },
        JSON.stringify({ notification_id: '11111111-1111-4111-8111-111111111111' }),
      ),
    );
    expect(enRes.status).toBe(200);
    expect(pushServerMocks.sendWebPushToSubscriptions).toHaveBeenLastCalledWith(
      expect.any(Array),
      expect.objectContaining({
        title: 'Scores revealed',
        body: 'Scores revealed for Round 5 in Club: Transa',
      }),
      expect.any(Object),
    );

    // Recipient with locale = null -> falls back to pt-BR
    pushServerMocks.createPushAdminClient.mockReturnValue(createMockAdmin(null));
    const ptRes = await POST(
      makeRequest(
        { authorization: 'Bearer test-dispatch-secret-value-123456' },
        JSON.stringify({ notification_id: '11111111-1111-4111-8111-111111111111' }),
      ),
    );
    expect(ptRes.status).toBe(200);
    expect(pushServerMocks.sendWebPushToSubscriptions).toHaveBeenLastCalledWith(
      expect.any(Array),
      expect.objectContaining({
        title: 'Notas reveladas',
        body: 'Notas reveladas na Rodada 5 em Club: Transa',
      }),
      expect.any(Object),
    );
  });
});
