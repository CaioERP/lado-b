import 'server-only';

import { createHash, timingSafeEqual } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { sendNotification, type RequestOptions } from 'web-push';
import { PUSH_TTL_SECONDS, type PushMessage, type PushUrgency } from '@/lib/domain/push';
import type { Database } from '@/lib/supabase/database.types';
import { createResilientFetch } from '@/lib/supabase/env';

export interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushSendSummary {
  sent: number;
  failed: number;
  succeededIds: string[];
  expiredIds: string[];
}

/**
 * Server-only Supabase admin client built with SUPABASE_SERVICE_ROLE_KEY.
 *
 * SECURITY BOUNDARY:
 * - Strictly server-only (`import 'server-only'`). Never import in client code.
 * - Used ONLY by `/api/push/dispatch` (after verifying `PUSH_DISPATCH_SECRET`) to read a single
 *   notification by ID, check its owner's push preferences/subscriptions, and clean up expired
 *   push endpoints (404/410) or update `last_success_at`.
 */
export function createPushAdminClient(): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    return null;
  }

  return createClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      fetch: createResilientFetch(10_000),
    },
  });
}

export function getVapidConfig(): VapidConfig | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim();

  if (!publicKey || !privateKey || !subject) {
    return null;
  }

  return { publicKey, privateKey, subject };
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

/**
 * Verifies an `Authorization: Bearer <token>` header against the configured secret using a
 * constant-time SHA-256 comparison (never leaks length or contents).
 */
export function verifyPushDispatchBearer(
  authorizationHeader: string | null,
  expectedSecret: string | undefined = process.env.PUSH_DISPATCH_SECRET,
): boolean {
  const secret = expectedSecret?.trim();
  if (!secret || !authorizationHeader) {
    return false;
  }

  const match = /^Bearer\s+(\S+)$/i.exec(authorizationHeader.trim());
  if (!match?.[1]) {
    return false;
  }

  const provided = match[1];
  return timingSafeEqual(sha256(provided), sha256(secret));
}

function getWebPushStatusCode(error: unknown): number | null {
  if (typeof error === 'object' && error !== null && 'statusCode' in error) {
    const status = (error as { statusCode?: unknown }).statusCode;
    if (typeof status === 'number' && Number.isInteger(status)) {
      return status;
    }
  }
  return null;
}

export async function sendWebPushToSubscriptions(
  subscriptions: readonly PushSubscriptionRecord[],
  message: PushMessage,
  options: {
    urgency: PushUrgency;
    ttlSeconds?: number;
    vapid?: VapidConfig;
  },
): Promise<PushSendSummary> {
  if (subscriptions.length === 0) {
    return { sent: 0, failed: 0, succeededIds: [], expiredIds: [] };
  }

  const vapid = options.vapid ?? getVapidConfig();
  if (!vapid) {
    return { sent: 0, failed: subscriptions.length, succeededIds: [], expiredIds: [] };
  }

  const payloadJson = JSON.stringify({
    title: message.title,
    body: message.body,
    url: message.url,
    tag: message.tag,
  });

  const requestOptions: RequestOptions = {
    TTL: options.ttlSeconds ?? PUSH_TTL_SECONDS,
    urgency: options.urgency,
    timeout: 8_000,
    vapidDetails: {
      subject: vapid.subject,
      publicKey: vapid.publicKey,
      privateKey: vapid.privateKey,
    },
  };

  const results = await Promise.allSettled(
    subscriptions.map((sub) =>
      sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
        },
        payloadJson,
        requestOptions,
      ),
    ),
  );

  const succeededIds: string[] = [];
  const expiredIds: string[] = [];
  let failed = 0;

  results.forEach((result, index) => {
    const sub = subscriptions[index];
    if (!sub) {
      return;
    }

    if (result.status === 'fulfilled') {
      succeededIds.push(sub.id);
      return;
    }

    const statusCode = getWebPushStatusCode(result.reason);
    if (statusCode === 404 || statusCode === 410) {
      expiredIds.push(sub.id);
    } else {
      failed += 1;
    }
  });

  return {
    sent: succeededIds.length,
    failed,
    succeededIds,
    expiredIds,
  };
}
