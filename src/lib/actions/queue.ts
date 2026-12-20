'use server';

import { revalidatePath } from 'next/cache';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type QueueActionResult = { ok: true; inQueue: boolean } | { ok: false; error: string };

export async function toggleListenQueueAction(
  albumId: string,
  nextInQueue: boolean,
  recommendedBy?: string | null,
): Promise<QueueActionResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'queue');
  const tCommon = getTranslator(locale, 'common');

  if (!UUID_REGEX.test(albumId)) {
    return { ok: false, error: t('errInvalidAlbum') };
  }

  if (recommendedBy !== undefined && recommendedBy !== null && !UUID_REGEX.test(recommendedBy)) {
    return { ok: false, error: t('errInvalidRecommendation') };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: tCommon('serviceUnavailable') };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: t('errAuthRequired') };
  }

  if (nextInQueue) {
    const payload: { user_id: string; album_id: string; recommended_by?: string | null } = {
      user_id: user.id,
      album_id: albumId,
    };
    if (recommendedBy) {
      payload.recommended_by = recommendedBy;
    }

    const { error: insertError } = await supabase.from('listen_queue').insert(payload);

    // Ignore duplicate key (23505) so repeated clicks stay idempotent.
    if (insertError && insertError.code !== '23505') {
      return { ok: false, error: t('errAddFailed') };
    }
  } else {
    const { error: deleteError } = await supabase
      .from('listen_queue')
      .delete()
      .eq('user_id', user.id)
      .eq('album_id', albumId);

    if (deleteError) {
      return { ok: false, error: t('errRemoveFailed') };
    }
  }

  revalidatePath('/');
  revalidatePath('/fila');
  revalidatePath('/notificacoes');
  revalidatePath(`/album/${albumId}`);

  return { ok: true, inQueue: nextInQueue };
}
