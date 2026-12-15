'use server';

import { revalidatePath } from 'next/cache';
import { importOrGetAlbumByDeezerId } from '@/lib/catalog/import-album';
import { isUuid } from '@/lib/data/albums';
import { createClient } from '@/lib/supabase/server';

export type RoundActionResult<T = undefined> =
  (T extends undefined ? { ok: true } : { ok: true; data: T }) | { ok: false; error: string };

function mapRoundMutationError(message: string): string {
  if (message.includes('not_authorized')) {
    return 'Apenas dono e admins podem gerenciar as rodadas deste grupo.';
  }
  if (message.includes('not_a_member')) {
    return 'Você não faz parte deste grupo.';
  }
  if (message.includes('not_current_picker')) {
    return 'Não é a sua vez de escolher o disco desta rodada.';
  }
  if (message.includes('picker_deadline_expired')) {
    return 'O prazo para escolher acabou e a vez passou para o próximo membro.';
  }
  if (message.includes('round_already_picked')) {
    return 'Esta rodada já tem um disco escolhido.';
  }
  if (message.includes('round_not_found')) {
    return 'Rodada não encontrada.';
  }
  if (message.includes('album_not_found')) {
    return 'Disco não encontrado no catálogo.';
  }
  if (message.includes('active_round_already_exists')) {
    return 'Já existe uma rodada ativa neste grupo.';
  }
  return 'Não foi possível concluir agora. Tente novamente em instantes.';
}

async function getAuthenticatedClient() {
  const supabase = await createClient();
  if (!supabase) {
    return {
      ok: false as const,
      error: 'Serviço indisponível no momento. Tente novamente.',
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false as const,
      error: 'Sua sessão expirou. Entre novamente para continuar.',
    };
  }

  return { ok: true as const, supabase, user };
}

export async function startRoundsAction(
  groupId: string,
): Promise<RoundActionResult<{ roundId: string | null }>> {
  if (!isUuid(groupId)) {
    return { ok: false, error: 'Grupo inválido.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { data, error } = await auth.supabase.rpc('start_rounds', {
    group_id: groupId,
  });

  if (error) {
    return { ok: false, error: mapRoundMutationError(error.message) };
  }

  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/grupos/${groupId}/configuracoes`);
  return { ok: true, data: { roundId: data ?? null } };
}

export async function stopRoundsAction(groupId: string): Promise<RoundActionResult> {
  if (!isUuid(groupId)) {
    return { ok: false, error: 'Grupo inválido.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase.rpc('stop_rounds', {
    group_id: groupId,
  });

  if (error) {
    return { ok: false, error: mapRoundMutationError(error.message) };
  }

  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/grupos/${groupId}/configuracoes`);
  return { ok: true };
}

function mapCloseRoundEarlyError(message: string): string {
  if (message.includes('not_authorized')) {
    return 'Só quem escolheu o disco ou um admin do grupo pode encerrar a rodada.';
  }
  if (message.includes('not_a_member')) {
    return 'Você não faz parte deste grupo.';
  }
  if (message.includes('round_already_closed')) {
    return 'Esta rodada já foi encerrada.';
  }
  if (message.includes('round_not_open')) {
    return 'Esta rodada ainda não está aberta para encerrar.';
  }
  if (message.includes('round_not_found')) {
    return 'Rodada não encontrada.';
  }
  return 'Não foi possível encerrar a rodada agora. Tente novamente em instantes.';
}

export async function closeRoundEarlyAction(
  groupId: string,
  roundId: string,
  roundNumber: number,
  albumId?: string | null,
): Promise<RoundActionResult> {
  if (!isUuid(groupId) || !isUuid(roundId) || !Number.isInteger(roundNumber) || roundNumber < 1) {
    return { ok: false, error: 'Rodada inválida.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase.rpc('close_round_early', {
    target_round_id: roundId,
  });

  if (error) {
    return { ok: false, error: mapCloseRoundEarlyError(error.message) };
  }

  revalidatePath(`/grupos/${groupId}/rodadas/${roundNumber}`);
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath('/');
  if (albumId && isUuid(albumId)) {
    revalidatePath(`/album/${albumId}`);
  }

  return { ok: true };
}

export async function pickDeezerAlbumForRoundAction(
  groupId: string,
  roundId: string,
  deezerId: number,
): Promise<RoundActionResult<{ groupId: string; roundNumber: number; albumId: string }>> {
  if (!isUuid(groupId) || !isUuid(roundId)) {
    return { ok: false, error: 'Rodada inválida.' };
  }

  if (!Number.isSafeInteger(deezerId) || deezerId <= 0) {
    return { ok: false, error: 'Disco inválido.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  // Verify the caller is the current picker before importing from Deezer.
  await auth.supabase.rpc('advance_group_rounds', { group_id: groupId });

  const { data: roundCheck } = await auth.supabase
    .from('rounds')
    .select('id, album_id, picker_id, picker_deadline')
    .eq('id', roundId)
    .eq('group_id', groupId)
    .maybeSingle();

  if (!roundCheck) {
    return { ok: false, error: 'Rodada não encontrada.' };
  }

  if (roundCheck.album_id !== null) {
    return { ok: false, error: 'Esta rodada já tem um disco escolhido.' };
  }

  if (roundCheck.picker_id !== auth.user.id) {
    return { ok: false, error: 'Não é a sua vez de escolher o disco desta rodada.' };
  }

  const importResult = await importOrGetAlbumByDeezerId(deezerId);
  if (!importResult.ok) {
    return { ok: false, error: importResult.message };
  }

  const { data, error } = await auth.supabase.rpc('pick_round_album', {
    round_id: roundId,
    album_id: importResult.albumId,
  });

  if (error) {
    return { ok: false, error: mapRoundMutationError(error.message) };
  }

  const row = Array.isArray(data) ? data[0] : null;
  if (!row) {
    return { ok: false, error: 'Não foi possível abrir a rodada agora. Tente novamente.' };
  }

  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/grupos/${groupId}/rodadas/${row.round_number}`);
  revalidatePath(`/album/${importResult.albumId}`);
  revalidatePath('/buscar');

  return {
    ok: true,
    data: {
      groupId: row.group_id,
      roundNumber: row.round_number,
      albumId: row.picked_album_id,
    },
  };
}
