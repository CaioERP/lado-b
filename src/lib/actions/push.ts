'use server';

import { revalidatePath } from 'next/cache';
import {
  buildTestPushMessage,
  MAX_PUSH_SUBSCRIPTIONS_PER_USER,
  TEST_PUSH_COOLDOWN_MS,
  validateDisabledKinds,
  validatePushEndpoint,
  validatePushSubscriptionInput,
  type PushSubscriptionInput,
} from '@/lib/domain/push';
import type { NotificationKind } from '@/lib/domain/social';
import { getVapidConfig, sendWebPushToSubscriptions } from '@/lib/push/server';
import { createClient } from '@/lib/supabase/server';

export type SavePushSubscriptionResult =
  { ok: true; subscriptionCount: number } | { ok: false; error: string };

export type DeletePushSubscriptionResult =
  { ok: true; subscriptionCount: number } | { ok: false; error: string };

export type UpdatePushPreferencesResult =
  { ok: true; disabledKinds: NotificationKind[] } | { ok: false; error: string };

export type SendTestPushResult =
  { ok: true; sent: number; message: string } | { ok: false; error: string };

// Simple best-effort per-user rate limit (1 test notification every 30s per server instance).
const lastTestPushByUser = new Map<string, number>();

function checkAndRecordTestPushRateLimit(userId: string, nowMs = Date.now()): number {
  const lastMs = lastTestPushByUser.get(userId);
  if (lastMs !== undefined) {
    const elapsed = nowMs - lastMs;
    if (elapsed < TEST_PUSH_COOLDOWN_MS) {
      return Math.ceil((TEST_PUSH_COOLDOWN_MS - elapsed) / 1000);
    }
  }

  if (lastTestPushByUser.size > 1000) {
    const cutoff = nowMs - TEST_PUSH_COOLDOWN_MS;
    for (const [key, ts] of lastTestPushByUser.entries()) {
      if (ts < cutoff) {
        lastTestPushByUser.delete(key);
      }
    }
  }

  lastTestPushByUser.set(userId, nowMs);
  return 0;
}

export async function savePushSubscription(
  input: PushSubscriptionInput,
): Promise<SavePushSubscriptionResult> {
  const validation = validatePushSubscriptionInput(input);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: 'Serviço indisponível no momento. Tente novamente.' };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: 'Sua sessão expirou. Entre novamente para ativar as notificações.' };
  }

  const { endpoint, p256dh, auth, userAgent } = validation.value;

  const { data: existingRows, error: listError } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth, created_at, last_success_at')
    .eq('user_id', user.id)
    .order('last_success_at', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: true });

  if (listError) {
    return { ok: false, error: 'Não foi possível salvar este aparelho agora. Tente novamente.' };
  }

  const existing = existingRows ?? [];
  const sameEndpoint = existing.find((row) => row.endpoint === endpoint);

  if (sameEndpoint) {
    if (sameEndpoint.p256dh === p256dh && sameEndpoint.auth === auth) {
      return { ok: true, subscriptionCount: existing.length };
    }

    // Keys rotated on the same endpoint: replace the user's own row.
    await supabase
      .from('push_subscriptions')
      .delete()
      .eq('id', sameEndpoint.id)
      .eq('user_id', user.id);
  } else if (existing.length >= MAX_PUSH_SUBSCRIPTIONS_PER_USER) {
    // Keep at most MAX_PUSH_SUBSCRIPTIONS_PER_USER devices by pruning the stalest one(s).
    const pruneCount = existing.length - MAX_PUSH_SUBSCRIPTIONS_PER_USER + 1;
    const idsToRemove = existing.slice(0, pruneCount).map((row) => row.id);
    if (idsToRemove.length > 0) {
      await supabase
        .from('push_subscriptions')
        .delete()
        .eq('user_id', user.id)
        .in('id', idsToRemove);
    }
  }

  const { error: insertError } = await supabase.from('push_subscriptions').insert({
    user_id: user.id,
    endpoint,
    p256dh,
    auth,
    user_agent: userAgent,
  });

  if (insertError) {
    if (insertError.code === '23505') {
      return {
        ok: false,
        error:
          'Este aparelho já está vinculado a outra conta. Desative nas configurações da outra conta ou recarregue a página.',
      };
    }
    return { ok: false, error: 'Não foi possível ativar as notificações agora. Tente novamente.' };
  }

  const { count } = await supabase
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id);

  revalidatePath('/perfil/editar');
  return { ok: true, subscriptionCount: count ?? Math.max(1, existing.length) };
}

export async function deletePushSubscription(
  rawEndpoint: string,
): Promise<DeletePushSubscriptionResult> {
  const validation = validatePushEndpoint(rawEndpoint);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: 'Serviço indisponível no momento. Tente novamente.' };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      error: 'Sua sessão expirou. Entre novamente para desativar as notificações.',
    };
  }

  const { error: deleteError } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('user_id', user.id)
    .eq('endpoint', validation.value);

  if (deleteError) {
    return {
      ok: false,
      error: 'Não foi possível desativar neste aparelho agora. Tente novamente.',
    };
  }

  const { count } = await supabase
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id);

  revalidatePath('/perfil/editar');
  return { ok: true, subscriptionCount: count ?? 0 };
}

export async function updatePushPreferences(
  disabledKinds: readonly string[],
): Promise<UpdatePushPreferencesResult> {
  const validation = validateDisabledKinds(disabledKinds);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: 'Serviço indisponível no momento. Tente novamente.' };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: 'Sua sessão expirou. Entre novamente para salvar preferências.' };
  }

  const { error: upsertError } = await supabase.from('push_preferences').upsert(
    {
      user_id: user.id,
      disabled_kinds: validation.value,
    },
    { onConflict: 'user_id' },
  );

  if (upsertError) {
    return {
      ok: false,
      error: 'Não foi possível salvar suas preferências agora. Tente novamente.',
    };
  }

  revalidatePath('/perfil/editar');
  return { ok: true, disabledKinds: validation.value };
}

export async function sendTestPush(): Promise<SendTestPushResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: 'Serviço indisponível no momento. Tente novamente.' };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: 'Sua sessão expirou. Entre novamente para testar.' };
  }

  const waitSeconds = checkAndRecordTestPushRateLimit(user.id);
  if (waitSeconds > 0) {
    return {
      ok: false,
      error: `Aguarde ${waitSeconds}s antes de enviar outro teste.`,
    };
  }

  const vapid = getVapidConfig();
  if (!vapid) {
    return { ok: false, error: 'Envio de notificações indisponível no momento.' };
  }

  const { data: subscriptions, error: subsError } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', user.id);

  if (subsError) {
    return { ok: false, error: 'Não foi possível enviar o teste agora. Tente novamente.' };
  }

  if (!subscriptions || subscriptions.length === 0) {
    return { ok: false, error: 'Ative as notificações neste aparelho antes de testar.' };
  }

  const summary = await sendWebPushToSubscriptions(subscriptions, buildTestPushMessage(), {
    urgency: 'high',
    ttlSeconds: 300,
    vapid,
  });

  if (summary.expiredIds.length > 0) {
    await supabase
      .from('push_subscriptions')
      .delete()
      .eq('user_id', user.id)
      .in('id', summary.expiredIds);
    revalidatePath('/perfil/editar');
  }

  if (summary.sent > 0) {
    return {
      ok: true,
      sent: summary.sent,
      message:
        summary.sent === 1
          ? 'Notificação de teste enviada. Confira no aparelho.'
          : `Notificação de teste enviada para ${summary.sent} aparelhos.`,
    };
  }

  if (summary.expiredIds.length > 0) {
    return {
      ok: false,
      error: 'A autorização deste aparelho expirou. Desative e ative novamente.',
    };
  }

  return {
    ok: false,
    error: 'Não foi possível enviar a notificação de teste agora. Tente novamente em instantes.',
  };
}
