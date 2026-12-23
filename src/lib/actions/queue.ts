'use server';

import { revalidatePath } from 'next/cache';
import { insertListenQueueRow } from '@/lib/actions/queue-insert';
import { importAndQueueDeezerAlbum } from '@/lib/catalog/queue-deezer-album';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type QueueActionResult = { ok: true; inQueue: boolean } | { ok: false; error: string };
export type DeezerQueueActionResult = { ok: true; albumId: string } | { ok: false; error: string };

function revalidateQueueViews(albumId: string) {
  revalidatePath('/');
  revalidatePath('/buscar');
  revalidatePath('/fila');
  revalidatePath('/descobrir');
  revalidatePath('/em-alta');
  revalidatePath('/notificacoes');
  revalidatePath('/match/[username]', 'page');
  revalidatePath(`/album/${albumId}`);
}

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
    const insertResult = await insertListenQueueRow(supabase, {
      userId: user.id,
      albumId,
      recommendedBy,
    });
    if (!insertResult.ok) {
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

  revalidateQueueViews(albumId);

  return { ok: true, inQueue: nextInQueue };
}

/**
 * Imports a Deezer album on demand and adds it to the viewer's listen queue.
 * Never attaches `recommended_by`.
 */
export async function addDeezerAlbumToQueueAction(
  deezerAlbumId: number,
): Promise<DeezerQueueActionResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'queue');
  const tCommon = getTranslator(locale, 'common');

  if (
    typeof deezerAlbumId !== 'number' ||
    !Number.isSafeInteger(deezerAlbumId) ||
    deezerAlbumId <= 0
  ) {
    return { ok: false, error: t('errInvalidAlbum') };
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

  const result = await importAndQueueDeezerAlbum(supabase, {
    userId: user.id,
    deezerAlbumId,
  });
  if (!result.ok) {
    return {
      ok: false,
      error: result.kind === 'import' && result.message ? result.message : t('errAddFailed'),
    };
  }

  revalidateQueueViews(result.albumId);

  return { ok: true, albumId: result.albumId };
}
