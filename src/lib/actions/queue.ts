'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type QueueActionResult =
  | { ok: true; inQueue: boolean }
  | { ok: false; error: string };

export async function toggleListenQueueAction(
  albumId: string,
  nextInQueue: boolean,
  recommendedBy?: string | null,
): Promise<QueueActionResult> {
  if (!UUID_REGEX.test(albumId)) {
    return { ok: false, error: 'Disco inválido.' };
  }

  if (recommendedBy !== undefined && recommendedBy !== null && !UUID_REGEX.test(recommendedBy)) {
    return { ok: false, error: 'Indicação inválida.' };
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
    return { ok: false, error: 'Entre na sua conta para atualizar sua fila.' };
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
      return { ok: false, error: 'Não foi possível adicionar à fila agora. Tente novamente.' };
    }
  } else {
    const { error: deleteError } = await supabase
      .from('listen_queue')
      .delete()
      .eq('user_id', user.id)
      .eq('album_id', albumId);

    if (deleteError) {
      return { ok: false, error: 'Não foi possível remover da fila agora. Tente novamente.' };
    }
  }

  revalidatePath('/');
  revalidatePath('/fila');
  revalidatePath(`/album/${albumId}`);

  return { ok: true, inQueue: nextInQueue };
}
