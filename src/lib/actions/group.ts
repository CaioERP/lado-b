'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { importOrGetAlbumByDeezerId, type ImportAlbumResult } from '@/lib/catalog/import-album';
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
import { isMissingRelationError } from '@/lib/domain/mentions';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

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

function mapGroupMutationError(message: string, locale: Locale): string {
  const t = getTranslator(locale, 'groups');
  if (message.includes('user_group_limit_reached')) {
    return t('errUserGroupLimit', { max: USER_MAX_GROUPS });
  }
  if (message.includes('group_full')) {
    return t('errGroupFull');
  }
  if (message.includes('invalid_group_name') || message.includes('groups_name_length_check')) {
    return t('errGroupNameRange');
  }
  if (message.includes('not_authorized')) {
    return t('errNotAuthorized');
  }
  if (message.includes('cannot_remove_owner')) {
    return t('errCannotRemoveOwner');
  }
  if (message.includes('cannot_remove_self')) {
    return t('errCannotRemoveSelf');
  }
  if (message.includes('target_not_member')) {
    return t('errTargetNotMember');
  }
  if (message.includes('not_a_member')) {
    return t('errNotMember');
  }
  if (message.includes('already_owner')) {
    return t('errAlreadyOwner');
  }
  if (message.includes('invalid_role') || message.includes('cannot_change_owner_role')) {
    return t('errCannotChangeRole');
  }

  return t('errGeneric');
}

function mapImportAlbumError(
  result: Extract<ImportAlbumResult, { ok: false }>,
  locale: Locale,
): string {
  const t = getTranslator(locale, 'groups');
  const tCommon = getTranslator(locale, 'common');
  switch (result.reason) {
    case 'invalid_id':
      return t('errInvalidAlbum');
    case 'not_found':
      return t('errImportAlbumNotFound');
    case 'not_configured':
      return tCommon('serviceUnavailable');
    case 'upstream_error':
      return t('errImportAlbumUnavailable');
  }
}

async function getAuthenticatedClient(locale: Locale) {
  const tCommon = getTranslator(locale, 'common');
  const tGroups = getTranslator(locale, 'groups');

  const supabase = await createClient();
  if (!supabase) {
    return {
      ok: false as const,
      error: tCommon('serviceUnavailable'),
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false as const,
      error: tGroups('errSessionExpired'),
    };
  }

  return { ok: true as const, supabase, user };
}

export async function createGroupAction(
  rawName: string,
): Promise<GroupActionResult<{ groupId: string }>> {
  const locale = await getLocale();
  const validation = validateGroupName(rawName, locale);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return auth;
  }

  const { data: groupId, error } = await auth.supabase.rpc('create_group', {
    name: validation.value,
  });

  if (error || !groupId) {
    return { ok: false, error: mapGroupMutationError(error?.message ?? '', locale) };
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

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return {
      ok: false,
      error:
        auth.error === tCommon('serviceUnavailable')
          ? tCommon('serviceUnavailable')
          : tOnboarding('inviteAuthExpired'),
    };
  }

  const { data, error } = await auth.supabase.rpc('accept_invite', {
    token: cleanToken,
  });

  if (error) {
    return { ok: false, error: mapGroupMutationError(error.message, locale) };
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
  const locale = await getLocale();
  const t = getTranslator(locale, 'groups');

  if (!isUuid(groupId)) {
    return { ok: false, error: t('errInvalidGroup') };
  }

  const configResult = validateInviteConfig({ expiryDays, maxUses }, locale);
  if (!configResult.ok) {
    return { ok: false, error: configResult.error };
  }

  const auth = await getAuthenticatedClient(locale);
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
        error?.code === '42501' ? t('errCreateInviteUnauthorized') : t('errCreateInviteFailed'),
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
  const locale = await getLocale();
  const t = getTranslator(locale, 'groups');

  if (!isUuid(groupId) || !isUuid(inviteId)) {
    return { ok: false, error: t('errInvalidInvite') };
  }

  const auth = await getAuthenticatedClient(locale);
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
    return { ok: false, error: t('errRevokeInviteFailed') };
  }

  if (!data) {
    return { ok: false, error: t('errInviteAlreadyRevoked') };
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
  const locale = await getLocale();
  const t = getTranslator(locale, 'groups');

  if (!isUuid(groupId)) {
    return { ok: false, error: t('errInvalidGroup') };
  }

  const validation = validateGroupSettings(input, locale);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const auth = await getAuthenticatedClient(locale);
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
      error: error ? mapGroupMutationError(error.message, locale) : t('errEditGroupUnauthorized'),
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
  const locale = await getLocale();
  const t = getTranslator(locale, 'groups');

  if (!isUuid(groupId)) {
    return { ok: false, error: t('errInvalidGroup') };
  }

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return auth;
  }

  const { data: group } = await auth.supabase
    .from('groups')
    .select('id, name, owner_id')
    .eq('id', groupId)
    .maybeSingle();

  if (!group) {
    return { ok: false, error: t('errGroupNotFound') };
  }

  if (group.owner_id !== auth.user.id) {
    return { ok: false, error: t('errDeleteGroupUnauthorized') };
  }

  if (confirmationName.trim() !== group.name.trim()) {
    return { ok: false, error: t('errDeleteGroupMismatch', { groupName: group.name }) };
  }

  const { error } = await auth.supabase.from('groups').delete().eq('id', groupId);

  if (error) {
    return { ok: false, error: t('errDeleteGroupFailed') };
  }

  revalidatePath('/grupos');
  redirect('/grupos');
}

export async function leaveGroupAction(
  groupId: string,
): Promise<GroupActionResult<{ groupDeleted: boolean }>> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'groups');

  if (!isUuid(groupId)) {
    return { ok: false, error: t('errInvalidGroup') };
  }

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return auth;
  }

  const { data, error } = await auth.supabase.rpc('leave_group', {
    group_id: groupId,
  });

  if (error) {
    return { ok: false, error: mapGroupMutationError(error.message, locale) };
  }

  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
  return { ok: true, data: { groupDeleted: Boolean(data) } };
}

export async function removeMemberAction(
  groupId: string,
  targetUserId: string,
): Promise<GroupActionResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'groups');

  if (!isUuid(groupId) || !isUuid(targetUserId)) {
    return { ok: false, error: t('errInvalidData') };
  }

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase.rpc('remove_member', {
    group_id: groupId,
    user_id: targetUserId,
  });

  if (error) {
    return { ok: false, error: mapGroupMutationError(error.message, locale) };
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
  const locale = await getLocale();
  const t = getTranslator(locale, 'groups');

  if (!isUuid(groupId) || !isUuid(targetUserId)) {
    return { ok: false, error: t('errInvalidData') };
  }

  if (role !== 'admin' && role !== 'member') {
    return { ok: false, error: t('errInvalidRole') };
  }

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase.rpc('set_member_role', {
    group_id: groupId,
    user_id: targetUserId,
    role,
  });

  if (error) {
    return { ok: false, error: mapGroupMutationError(error.message, locale) };
  }

  revalidatePath(`/grupos/${groupId}`);
  return { ok: true };
}

export async function transferOwnershipAction(
  groupId: string,
  newOwnerId: string,
): Promise<GroupActionResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'groups');

  if (!isUuid(groupId) || !isUuid(newOwnerId)) {
    return { ok: false, error: t('errInvalidData') };
  }

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase.rpc('transfer_ownership', {
    group_id: groupId,
    new_owner_id: newOwnerId,
  });

  if (error) {
    return { ok: false, error: mapGroupMutationError(error.message, locale) };
  }

  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/grupos/${groupId}/configuracoes`);
  return { ok: true };
}

async function saveGroupAlbumTags(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  groupId: string,
  albumId: string,
  taggedBy: string,
  rawTaggedUserIds?: readonly string[],
): Promise<void> {
  if (!rawTaggedUserIds || rawTaggedUserIds.length === 0) {
    return;
  }

  const candidateIds = Array.from(
    new Set(
      rawTaggedUserIds
        .map((id) => id.trim())
        .filter((id) => isUuid(id) && id !== taggedBy),
    ),
  );
  if (candidateIds.length === 0) {
    return;
  }

  // Validate server-side that every tagged user is a current member of this group.
  const { data: validMembers } = await supabase
    .from('group_members')
    .select('user_id')
    .eq('group_id', groupId)
    .in('user_id', candidateIds);

  const validIds = (validMembers ?? [])
    .map((row) => row.user_id)
    .filter((id) => id !== taggedBy);
  if (validIds.length === 0) {
    return;
  }

  const { error } = await supabase.from('group_album_tags').insert(
    validIds.map((userId) => ({
      group_id: groupId,
      album_id: albumId,
      user_id: userId,
      tagged_by: taggedBy,
    })),
  );

  // Gracefully ignore missing-table errors if the remote DB hasn't applied the mentions migration yet.
  if (error && !isMissingRelationError(error) && error.code !== '23505') {
    // Non-fatal: the indication itself already succeeded.
  }
}

export async function addAlbumToGroupAction(
  groupId: string,
  albumId: string,
  rawNote?: string | null,
  rawTaggedUserIds?: readonly string[],
): Promise<GroupActionResult<{ alreadyInGroup: boolean }>> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'groups');

  if (!isUuid(groupId) || !isUuid(albumId)) {
    return { ok: false, error: t('errInvalidGroupOrAlbum') };
  }

  const noteResult = validateGroupAlbumNote(rawNote, locale);
  if (!noteResult.ok) {
    return { ok: false, error: noteResult.error };
  }

  const auth = await getAuthenticatedClient(locale);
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
      return { ok: false, error: t('errAddAlbumNotMember') };
    }
    return { ok: false, error: t('errAddAlbumFailed') };
  }

  await saveGroupAlbumTags(auth.supabase, groupId, albumId, auth.user.id, rawTaggedUserIds);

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
  rawTaggedUserIds?: readonly string[],
): Promise<GroupActionResult<{ albumId: string; alreadyInGroup: boolean }>> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'groups');

  if (!isUuid(groupId)) {
    return { ok: false, error: t('errInvalidGroup') };
  }

  if (!Number.isSafeInteger(deezerId) || deezerId <= 0) {
    return { ok: false, error: t('errInvalidAlbum') };
  }

  const noteResult = validateGroupAlbumNote(rawNote, locale);
  if (!noteResult.ok) {
    return { ok: false, error: noteResult.error };
  }

  const auth = await getAuthenticatedClient(locale);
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
    return { ok: false, error: t('errAddAlbumNotMember') };
  }

  const importResult = await importOrGetAlbumByDeezerId(deezerId);
  if (!importResult.ok) {
    return { ok: false, error: mapImportAlbumError(importResult, locale) };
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
      error: t('errAddDeezerAlbumFailed'),
    };
  }

  await saveGroupAlbumTags(
    auth.supabase,
    groupId,
    importResult.albumId,
    auth.user.id,
    rawTaggedUserIds,
  );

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
  const locale = await getLocale();
  const t = getTranslator(locale, 'groups');

  if (!isUuid(groupId) || !isUuid(albumId)) {
    return { ok: false, error: t('errInvalidGroupOrAlbum') };
  }

  const auth = await getAuthenticatedClient(locale);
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
    return { ok: false, error: t('errRemoveAlbumFailed') };
  }

  if (!data) {
    return {
      ok: false,
      error: t('errRemoveAlbumUnauthorized'),
    };
  }

  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/album/${albumId}`);
  return { ok: true };
}
