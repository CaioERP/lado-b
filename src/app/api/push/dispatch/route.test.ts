import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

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
});
