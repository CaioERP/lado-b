'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { importOrGetAlbumByDeezerId } from '@/lib/catalog/import-album';
import { isUuid } from '@/lib/data/albums';
import {
  getInviteErrorDescription,
  USER_MAX_GROUPS,
  validateGroupAlbumNote,
  validateGroupName,
  validateGroupSettings,
  validateInviteConfig,
  type InviteInvalidReason,
} from '@/lib/domain/group';
import { createClient } from '@/lib/supabase/server';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';

export type GroupActionResult<T = undefined> =
  (T extends undefined ? { ok: true } : { ok: true; data: T }) | { ok: false; error: string };

export interface CreatedInvitePayload {
  id: string;
  token: string;
  expiresAt: string;
  maxUses: number;
  uses: number;
  createdAt: string;
}

function mapGroupMutationError(message: string): string {
  if (message.includes('user_group_limit_reached')) {
    return `Você já participa de ${USER_MAX_GROUPS} grupos. Saia de um grupo para criar ou entrar em outro.`;
  }
  if (message.includes('group_full')) {
    return 'Este grupo já atingiu o limite de 20 membros.';
  }
  if (message.includes('invalid_group_name') || message.includes('groups_name_length_check')) {
    return 'O nome do grupo precisa ter entre 1 e 40 caracteres.';
  }
  if (message.includes('not_authorized')) {
    return 'Você não tem permissão para fazer essa alteração neste grupo.';
  }
  if (message.includes('cannot_remove_owner')) {
    return 'Não é possível remover quem é dono do grupo.';
  }
  if (message.includes('cannot_remove_self')) {
    return 'Para sair do grupo, use a opção "Sair do grupo".';
  }
  if (message.includes('target_not_member')) {
    return 'Essa pessoa não faz mais parte do grupo.';
  }
  if (message.includes('not_a_member')) {
    return 'Você não faz mais parte deste grupo.';
  }
  if (message.includes('already_owner')) {
    return 'Você já é dono deste grupo.';
  }
  if (message.includes('invalid_role') || message.includes('cannot_change_owner_role')) {
    return 'Não foi possível alterar o papel dessa pessoa.';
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

export async function createGroupAction(
  rawName: string,
): Promise<GroupActionResult<{ groupId: string }>> {
  const validation = validateGroupName(rawName);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { data: groupId, error } = await auth.supabase.rpc('create_group', {
    name: validation.value,
  });

  if (error || !groupId) {
    return { ok: false, error: mapGroupMutationError(error?.message ?? '') };
  }

  revalidatePath('/grupos');
  return { ok: true, data: { groupId } };
}

export async function acceptInviteAction(
  token: string,
): Promise<GroupActionResult<{ groupId: string; alreadyMember: boolean }>> {
  const locale = await getLocale();
  const tOnboarding = getTranslator(locale, 'onboarding');
  const tCommon = getTranslator(locale, 'common');

  const cleanToken = token.trim();
  if (!cleanToken) {
    return { ok: false, error: getInviteErrorDescription('not_found', locale) };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return {
      ok: false,
      error:
        auth.error === 'Serviço indisponível no momento. Tente novamente.'
          ? tCommon('serviceUnavailable')
          : tOnboarding('inviteAuthExpired'),
    };
  }

  const { data, error } = await auth.supabase.rpc('accept_invite', {
    token: cleanToken,
  });

  if (error) {
    return { ok: false, error: mapGroupMutationError(error.message) };
  }

  const row = Array.isArray(data) ? data[0] : null;
  if (!row) {
    return { ok: false, error: tOnboarding('inviteAcceptProcessError') };
  }

  if (row.error_code) {
    const reason = row.error_code as InviteInvalidReason;
    return { ok: false, error: getInviteErrorDescription(reason, locale) };
  }

  if (!row.group_id) {
    return { ok: false, error: tOnboarding('inviteAcceptJoinError') };
  }

  revalidatePath('/grupos');
  revalidatePath(`/grupos/${row.group_id}`);
  return {
    ok: true,
    data: {
      groupId: row.group_id,
      alreadyMember: Boolean(row.already_member),
    },
  };
}

export async function createInviteAction(
  groupId: string,
  expiryDays: number,
  maxUses: number,
): Promise<GroupActionResult<CreatedInvitePayload>> {
  if (!isUuid(groupId)) {
    return { ok: false, error: 'Grupo inválido.' };
  }

  const configResult = validateInviteConfig({ expiryDays, maxUses });
  if (!configResult.ok) {
    return { ok: false, error: configResult.error };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const expiresAt = new Date(
    Date.now() + configResult.value.expiryDays * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data, error } = await auth.supabase
    .from('group_invites')
    .insert({
      group_id: groupId,
      created_by: auth.user.id,
      expires_at: expiresAt,
      max_uses: configResult.value.maxUses,
    })
    .select('id, token, expires_at, max_uses, uses, created_at')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error:
        error?.code === '42501'
          ? 'Apenas dono e admins podem criar convites.'
          : 'Não foi possível criar o link de convite agora. Tente novamente.',
    };
  }

  revalidatePath(`/grupos/${groupId}/configuracoes`);

  return {
    ok: true,
    data: {
      id: data.id,
      token: data.token,
      expiresAt: data.expires_at,
      maxUses: data.max_uses,
      uses: data.uses,
      createdAt: data.created_at,
    },
  };
}

export async function revokeInviteAction(
  groupId: string,
  inviteId: string,
): Promise<GroupActionResult> {
  if (!isUuid(groupId) || !isUuid(inviteId)) {
    return { ok: false, error: 'Convite inválido.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { data, error } = await auth.supabase
    .from('group_invites')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', inviteId)
    .eq('group_id', groupId)
    .is('revoked_at', null)
    .select('id')
    .maybeSingle();

  if (error) {
    return { ok: false, error: 'Não foi possível revogar o convite agora. Tente novamente.' };
  }

  if (!data) {
    return { ok: false, error: 'Esse convite já foi revogado ou não foi encontrado.' };
  }

  revalidatePath(`/grupos/${groupId}/configuracoes`);
  return { ok: true };
}

export async function updateGroupSettingsAction(
  groupId: string,
  input: { name: string; roundDurationDays: number; pickerTimeoutHours: number },
): Promise<
  GroupActionResult<{ name: string; roundDurationDays: number; pickerTimeoutHours: number }>
> {
  if (!isUuid(groupId)) {
    return { ok: false, error: 'Grupo inválido.' };
  }

  const validation = validateGroupSettings(input);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { data, error } = await auth.supabase
    .from('groups')
    .update({
      name: validation.value.name,
      round_duration_days: validation.value.roundDurationDays,
      picker_timeout_hours: validation.value.pickerTimeoutHours,
    })
    .eq('id', groupId)
    .select('id, name, round_duration_days, picker_timeout_hours')
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      error: error
        ? mapGroupMutationError(error.message)
        : 'Você não tem permissão para editar este grupo.',
    };
  }

  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/grupos/${groupId}/configuracoes`);

  return {
    ok: true,
    data: {
      name: data.name,
      roundDurationDays: data.round_duration_days,
      pickerTimeoutHours: data.picker_timeout_hours,
    },
  };
}

export async function deleteGroupAction(
  groupId: string,
  confirmationName: string,
): Promise<GroupActionResult> {
  if (!isUuid(groupId)) {
    return { ok: false, error: 'Grupo inválido.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { data: group } = await auth.supabase
    .from('groups')
    .select('id, name, owner_id')
    .eq('id', groupId)
    .maybeSingle();

  if (!group) {
    return { ok: false, error: 'Grupo não encontrado.' };
  }

  if (group.owner_id !== auth.user.id) {
    return { ok: false, error: 'Apenas quem é dono pode excluir o grupo.' };
  }

  if (confirmationName.trim() !== group.name.trim()) {
    return { ok: false, error: `Digite "${group.name}" exatamente para confirmar a exclusão.` };
  }

  const { error } = await auth.supabase.from('groups').delete().eq('id', groupId);

  if (error) {
    return { ok: false, error: 'Não foi possível excluir o grupo agora. Tente novamente.' };
  }

  revalidatePath('/grupos');
  redirect('/grupos');
}

export async function leaveGroupAction(
  groupId: string,
): Promise<GroupActionResult<{ groupDeleted: boolean }>> {
  if (!isUuid(groupId)) {
    return { ok: false, error: 'Grupo inválido.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { data, error } = await auth.supabase.rpc('leave_group', {
    group_id: groupId,
  });

  if (error) {
    return { ok: false, error: mapGroupMutationError(error.message) };
  }

  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
  return { ok: true, data: { groupDeleted: Boolean(data) } };
}

export async function removeMemberAction(
  groupId: string,
  targetUserId: string,
): Promise<GroupActionResult> {
  if (!isUuid(groupId) || !isUuid(targetUserId)) {
    return { ok: false, error: 'Dados inválidos.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase.rpc('remove_member', {
    group_id: groupId,
    user_id: targetUserId,
  });

  if (error) {
    return { ok: false, error: mapGroupMutationError(error.message) };
  }

  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
  return { ok: true };
}

export async function setMemberRoleAction(
  groupId: string,
  targetUserId: string,
  role: 'admin' | 'member',
): Promise<GroupActionResult> {
  if (!isUuid(groupId) || !isUuid(targetUserId)) {
    return { ok: false, error: 'Dados inválidos.' };
  }

  if (role !== 'admin' && role !== 'member') {
    return { ok: false, error: 'Papel inválido.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase.rpc('set_member_role', {
    group_id: groupId,
    user_id: targetUserId,
    role,
  });

  if (error) {
    return { ok: false, error: mapGroupMutationError(error.message) };
  }

  revalidatePath(`/grupos/${groupId}`);
  return { ok: true };
}

export async function transferOwnershipAction(
  groupId: string,
  newOwnerId: string,
): Promise<GroupActionResult> {
  if (!isUuid(groupId) || !isUuid(newOwnerId)) {
    return { ok: false, error: 'Dados inválidos.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase.rpc('transfer_ownership', {
    group_id: groupId,
    new_owner_id: newOwnerId,
  });

  if (error) {
    return { ok: false, error: mapGroupMutationError(error.message) };
  }

  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/grupos/${groupId}/configuracoes`);
  return { ok: true };
}

export async function addAlbumToGroupAction(
  groupId: string,
  albumId: string,
  rawNote?: string | null,
): Promise<GroupActionResult<{ alreadyInGroup: boolean }>> {
  if (!isUuid(groupId) || !isUuid(albumId)) {
    return { ok: false, error: 'Grupo ou disco inválido.' };
  }

  const noteResult = validateGroupAlbumNote(rawNote);
  if (!noteResult.ok) {
    return { ok: false, error: noteResult.error };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase.from('group_albums').insert({
    group_id: groupId,
    album_id: albumId,
    added_by: auth.user.id,
    note: noteResult.value,
  });

  if (error) {
    if (error.code === '23505') {
      return { ok: true, data: { alreadyInGroup: true } };
    }
    if (error.code === '42501') {
      return { ok: false, error: 'Você precisa fazer parte do grupo para adicionar discos.' };
    }
    return { ok: false, error: 'Não foi possível adicionar o disco agora. Tente novamente.' };
  }

  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/album/${albumId}`);
  revalidatePath('/buscar');

  return { ok: true, data: { alreadyInGroup: false } };
}

export async function addDeezerAlbumToGroupAction(
  groupId: string,
  deezerId: number,
  rawNote?: string | null,
): Promise<GroupActionResult<{ albumId: string; alreadyInGroup: boolean }>> {
  if (!isUuid(groupId)) {
    return { ok: false, error: 'Grupo inválido.' };
  }

  if (!Number.isSafeInteger(deezerId) || deezerId <= 0) {
    return { ok: false, error: 'Disco inválido.' };
  }

  const noteResult = validateGroupAlbumNote(rawNote);
  if (!noteResult.ok) {
    return { ok: false, error: noteResult.error };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  // Verify membership through the user's session client before importing catalog data.
  const { data: membership } = await auth.supabase
    .from('group_members')
    .select('group_id')
    .eq('group_id', groupId)
    .eq('user_id', auth.user.id)
    .maybeSingle();

  if (!membership) {
    return { ok: false, error: 'Você precisa fazer parte do grupo para adicionar discos.' };
  }

  const importResult = await importOrGetAlbumByDeezerId(deezerId);
  if (!importResult.ok) {
    return { ok: false, error: importResult.message };
  }

  const { error } = await auth.supabase.from('group_albums').insert({
    group_id: groupId,
    album_id: importResult.albumId,
    added_by: auth.user.id,
    note: noteResult.value,
  });

  if (error) {
    if (error.code === '23505') {
      return { ok: true, data: { albumId: importResult.albumId, alreadyInGroup: true } };
    }
    return {
      ok: false,
      error: 'Não foi possível adicionar o disco ao grupo agora. Tente novamente.',
    };
  }

  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/album/${importResult.albumId}`);
  revalidatePath('/buscar');

  return { ok: true, data: { albumId: importResult.albumId, alreadyInGroup: false } };
}

export async function removeAlbumFromGroupAction(
  groupId: string,
  albumId: string,
): Promise<GroupActionResult> {
  if (!isUuid(groupId) || !isUuid(albumId)) {
    return { ok: false, error: 'Grupo ou disco inválido.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { data, error } = await auth.supabase
    .from('group_albums')
    .delete()
    .eq('group_id', groupId)
    .eq('album_id', albumId)
    .select('album_id')
    .maybeSingle();

  if (error) {
    return { ok: false, error: 'Não foi possível remover o disco agora. Tente novamente.' };
  }

  if (!data) {
    return {
      ok: false,
      error: 'Apenas quem adicionou o disco ou quem administra o grupo pode removê-lo.',
    };
  }

  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/album/${albumId}`);
  return { ok: true };
}
