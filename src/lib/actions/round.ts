'use server';

import { revalidatePath } from 'next/cache';
import { importOrGetAlbumByDeezerId, type ImportAlbumResult } from '@/lib/catalog/import-album';
import { isUuid } from '@/lib/data/albums';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

export type RoundActionResult<T = undefined> =
  (T extends undefined ? { ok: true } : { ok: true; data: T }) | { ok: false; error: string };

function mapRoundMutationError(message: string, locale: Locale): string {
  const t = getTranslator(locale, 'rounds');
  if (message.includes('not_authorized')) {
    return t('errManageUnauthorized');
  }
  if (message.includes('not_a_member')) {
    return t('errNotMember');
  }
  if (message.includes('not_current_picker')) {
    return t('errNotCurrentPicker');
  }
  if (message.includes('picker_deadline_expired')) {
    return t('errPickerDeadlineExpired');
  }
  if (message.includes('round_already_picked')) {
    return t('errAlreadyPicked');
  }
  if (message.includes('round_not_found')) {
    return t('errNotFound');
  }
  if (message.includes('album_not_found')) {
    return t('errAlbumNotFound');
  }
  if (message.includes('active_round_already_exists')) {
    return t('errActiveRoundExists');
  }
  return t('errGeneric');
}

function mapImportAlbumError(
  result: Extract<ImportAlbumResult, { ok: false }>,
  locale: Locale,
): string {
  const t = getTranslator(locale, 'rounds');
  const tCommon = getTranslator(locale, 'common');
  switch (result.reason) {
    case 'invalid_id':
      return t('errInvalidAlbum');
    case 'not_found':
      return t('errAlbumNotFound');
    case 'not_configured':
      return tCommon('serviceUnavailable');
    case 'upstream_error':
      return t('errImportAlbumUnavailable');
  }
}

async function getAuthenticatedClient(locale: Locale) {
  const tCommon = getTranslator(locale, 'common');
  const tRounds = getTranslator(locale, 'rounds');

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
      error: tRounds('errSessionExpired'),
    };
  }

  return { ok: true as const, supabase, user };
}

export async function startRoundsAction(
  groupId: string,
): Promise<RoundActionResult<{ roundId: string | null }>> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'rounds');

  if (!isUuid(groupId)) {
    return { ok: false, error: t('errInvalidGroup') };
  }

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return auth;
  }

  const { data, error } = await auth.supabase.rpc('start_rounds', {
    group_id: groupId,
  });

  if (error) {
    return { ok: false, error: mapRoundMutationError(error.message, locale) };
  }

  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/grupos/${groupId}/configuracoes`);
  return { ok: true, data: { roundId: data ?? null } };
}

export async function stopRoundsAction(groupId: string): Promise<RoundActionResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'rounds');

  if (!isUuid(groupId)) {
    return { ok: false, error: t('errInvalidGroup') };
  }

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase.rpc('stop_rounds', {
    group_id: groupId,
  });

  if (error) {
    return { ok: false, error: mapRoundMutationError(error.message, locale) };
  }

  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/grupos/${groupId}/configuracoes`);
  return { ok: true };
}

function mapCloseRoundEarlyError(message: string, locale: Locale): string {
  const t = getTranslator(locale, 'rounds');
  if (message.includes('not_authorized')) {
    return t('errCloseUnauthorized');
  }
  if (message.includes('not_a_member')) {
    return t('errNotMember');
  }
  if (message.includes('round_already_closed')) {
    return t('errAlreadyClosed');
  }
  if (message.includes('round_not_open')) {
    return t('errNotOpenToClose');
  }
  if (message.includes('round_not_found')) {
    return t('errNotFound');
  }
  return t('errCloseFailed');
}

export async function closeRoundEarlyAction(
  groupId: string,
  roundId: string,
  roundNumber: number,
  albumId?: string | null,
): Promise<RoundActionResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'rounds');

  if (!isUuid(groupId) || !isUuid(roundId) || !Number.isInteger(roundNumber) || roundNumber < 1) {
    return { ok: false, error: t('errInvalidRound') };
  }

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase.rpc('close_round_early', {
    target_round_id: roundId,
  });

  if (error) {
    return { ok: false, error: mapCloseRoundEarlyError(error.message, locale) };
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
  const locale = await getLocale();
  const t = getTranslator(locale, 'rounds');

  if (!isUuid(groupId) || !isUuid(roundId)) {
    return { ok: false, error: t('errInvalidRound') };
  }

  if (!Number.isSafeInteger(deezerId) || deezerId <= 0) {
    return { ok: false, error: t('errInvalidAlbum') };
  }

  const auth = await getAuthenticatedClient(locale);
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
    return { ok: false, error: t('errNotFound') };
  }

  if (roundCheck.album_id !== null) {
    return { ok: false, error: t('errAlreadyPicked') };
  }

  if (roundCheck.picker_id !== auth.user.id) {
    return { ok: false, error: t('errNotCurrentPicker') };
  }

  const importResult = await importOrGetAlbumByDeezerId(deezerId);
  if (!importResult.ok) {
    return { ok: false, error: mapImportAlbumError(importResult, locale) };
  }

  const { data, error } = await auth.supabase.rpc('pick_round_album', {
    round_id: roundId,
    album_id: importResult.albumId,
  });

  if (error) {
    return { ok: false, error: mapRoundMutationError(error.message, locale) };
  }

  const row = Array.isArray(data) ? data[0] : null;
  if (!row) {
    return { ok: false, error: t('errOpenRoundFailed') };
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
