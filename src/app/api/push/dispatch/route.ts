import { NextResponse, type NextRequest } from 'next/server';
import { isUuid } from '@/lib/data/albums';
import {
  buildPushMessage,
  getPushUrgency,
  isPushKindEnabled,
  PUSH_TTL_SECONDS,
} from '@/lib/domain/push';
import { isValidNotificationKind } from '@/lib/domain/social';
import { normalizeLocale } from '@/lib/i18n/config';
import {
  getVapidConfig,
  sendWebPushToSubscriptions,
  verifyPushDispatchBearer,
} from '@/lib/push/server';
import { createPushAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!verifyPushDispatchBearer(request.headers.get('authorization'))) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Corpo JSON inválido' }, { status: 400 });
  }

  const notificationId =
    typeof body === 'object' && body !== null && 'notification_id' in body
      ? (body as { notification_id?: unknown }).notification_id
      : null;

  if (typeof notificationId !== 'string' || !isUuid(notificationId)) {
    return NextResponse.json({ error: 'notification_id inválido' }, { status: 400 });
  }

  const admin = createPushAdminClient();
  const vapid = getVapidConfig();
  if (!admin || !vapid) {
    return NextResponse.json({ error: 'Serviço indisponível' }, { status: 503 });
  }

  try {
    const { data: notification, error: notifError } = await admin
      .from('notifications')
      .select('id, user_id, kind, payload')
      .eq('id', notificationId)
      .maybeSingle();

    if (notifError) {
      return NextResponse.json({ error: 'Erro ao carregar notificação' }, { status: 500 });
    }

    if (!notification) {
      return NextResponse.json({ ok: false, skipped: 'not_found' }, { status: 404 });
    }

    if (!isValidNotificationKind(notification.kind)) {
      return NextResponse.json({ ok: true, skipped: 'unsupported_kind', sent: 0 });
    }

    const [prefsRes, subsRes, profileRes] = await Promise.all([
      admin
        .from('push_preferences')
        .select('disabled_kinds')
        .eq('user_id', notification.user_id)
        .maybeSingle(),
      admin
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth')
        .eq('user_id', notification.user_id),
      admin.from('profiles').select('locale').eq('id', notification.user_id).maybeSingle(),
    ]);

    if (prefsRes.error || subsRes.error) {
      return NextResponse.json({ error: 'Erro ao carregar destinatário' }, { status: 500 });
    }

    if (!isPushKindEnabled(notification.kind, prefsRes.data?.disabled_kinds)) {
      return NextResponse.json({ ok: true, skipped: 'disabled_by_user', sent: 0 });
    }

    const subscriptions = subsRes.data ?? [];
    if (subscriptions.length === 0) {
      return NextResponse.json({ ok: true, skipped: 'no_subscriptions', sent: 0 });
    }

    const recipientLocale = normalizeLocale(profileRes.data?.locale);
    const message = buildPushMessage(
      notification.kind,
      notification.payload,
      new Date(),
      recipientLocale,
    );
    const urgency = getPushUrgency(notification.kind);
    const summary = await sendWebPushToSubscriptions(subscriptions, message, {
      urgency,
      ttlSeconds: PUSH_TTL_SECONDS,
      vapid,
    });

    const updates: PromiseLike<unknown>[] = [];
    if (summary.expiredIds.length > 0) {
      updates.push(admin.from('push_subscriptions').delete().in('id', summary.expiredIds));
    }
    if (summary.succeededIds.length > 0) {
      updates.push(
        admin
          .from('push_subscriptions')
          .update({ last_success_at: new Date().toISOString() })
          .in('id', summary.succeededIds),
      );
    }
    if (updates.length > 0) {
      await Promise.allSettled(updates);
    }

    return NextResponse.json({
      ok: true,
      sent: summary.sent,
      expired: summary.expiredIds.length,
      failed: summary.failed,
    });
  } catch {
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 });
  }
}
