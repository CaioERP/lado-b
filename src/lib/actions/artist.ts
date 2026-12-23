'use server';

import { revalidatePath } from 'next/cache';
import { importAndQueueDeezerAlbum } from '@/lib/catalog/queue-deezer-album';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

export type ArtistDeezerQueueActionResult =
  { ok: true; albumId: string } | { ok: false; error: string };

/**
 * Imports a Deezer album on demand and adds it to the viewer's listen queue from an artist page.
 * Never attaches `recommended_by` since the pick comes from artist navigation, not a friend tag.
 * Intentionally skips `revalidatePath('/artista/...')` so the suggestion stays in place until the next visit.
 */
export async function addArtistDeezerAlbumToQueueAction(
  deezerAlbumId: number,
): Promise<ArtistDeezerQueueActionResult> {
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

  revalidatePath('/');
  revalidatePath('/fila');
  revalidatePath('/notificacoes');
  revalidatePath(`/album/${result.albumId}`);

  return { ok: true, albumId: result.albumId };
}
