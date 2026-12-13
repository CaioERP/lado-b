'use server';

import { revalidatePath } from 'next/cache';
import { parseScoreInput } from '@/lib/domain/score';
import { createClient } from '@/lib/supabase/server';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SaveTrackRatingInput {
  albumId: string;
  trackId: string;
  score: number | string;
}

export type SaveTrackRatingResult =
  | { ok: true; score: number }
  | { ok: false; error: string };

export interface DeleteTrackRatingInput {
  albumId: string;
  trackId: string;
}

export type DeleteTrackRatingResult = { ok: true } | { ok: false; error: string };

function mapTrackRatingDbError(code: string | undefined, message: string): string {
  if (code === '23514' && message.includes('track_ratings_score_step_check')) {
    return 'Escolha uma nota entre 0 e 10, em passos de 0.5.';
  }

  if (code === '23503') {
    if (message.includes('track_ratings_track_same_album_fkey')) {
      return 'Esta faixa não pertence a este disco.';
    }
    return 'Disco ou faixa não encontrado.';
  }

  return 'Não foi possível salvar a nota da faixa agora. Tente novamente em instantes.';
}

export async function saveTrackRatingAction(
  input: SaveTrackRatingInput,
): Promise<SaveTrackRatingResult> {
  if (!UUID_REGEX.test(input.albumId) || !UUID_REGEX.test(input.trackId)) {
    return { ok: false, error: 'Faixa inválida.' };
  }

  const score = parseScoreInput(input.score);
  if (score === null) {
    return { ok: false, error: 'Escolha uma nota entre 0 e 10, em passos de 0.5.' };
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
    return { ok: false, error: 'Sua sessão expirou. Entre novamente para avaliar esta faixa.' };
  }

  const { error: upsertError } = await supabase.from('track_ratings').upsert(
    {
      user_id: user.id,
      track_id: input.trackId,
      album_id: input.albumId,
      score,
    },
    { onConflict: 'user_id,track_id' },
  );

  if (upsertError) {
    return {
      ok: false,
      error: mapTrackRatingDbError(upsertError.code, upsertError.message),
    };
  }

  revalidatePath(`/album/${input.albumId}`);
  revalidatePath('/grupos', 'layout');

  return { ok: true, score };
}

export async function deleteTrackRatingAction(
  input: DeleteTrackRatingInput,
): Promise<DeleteTrackRatingResult> {
  if (!UUID_REGEX.test(input.albumId) || !UUID_REGEX.test(input.trackId)) {
    return { ok: false, error: 'Faixa inválida.' };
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
    return { ok: false, error: 'Sua sessão expirou. Entre novamente para remover esta nota.' };
  }

  const { error: deleteError } = await supabase
    .from('track_ratings')
    .delete()
    .eq('user_id', user.id)
    .eq('track_id', input.trackId)
    .eq('album_id', input.albumId);

  if (deleteError) {
    return { ok: false, error: 'Não foi possível remover a nota da faixa agora. Tente novamente.' };
  }

  revalidatePath(`/album/${input.albumId}`);
  revalidatePath('/grupos', 'layout');

  return { ok: true };
}
