'use server';

import { revalidatePath } from 'next/cache';
import { importAndQueueDeezerAlbum } from '@/lib/catalog/queue-deezer-album';
import { isUuid } from '@/lib/data/albums';
import {
  computeAndSaveDiscoverySnapshot,
  loadDiscoveryPageData,
  type DiscoveryPageData,
} from '@/lib/data/discovery';
import {
  getManualRefreshRemainingMinutes,
  parseDiscoveryLevel,
  parseDiscoveryPool,
  type DiscoveryFeedbackKind,
  type DiscoveryLevel,
} from '@/lib/domain/discovery';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

export type DiscoveryQueueActionResult =
  { ok: true; albumId: string; added: boolean } | { ok: false; error: string };

export type DiscoveryFeedbackActionResult = { ok: true } | { ok: false; error: string };

export type DiscoveryRefreshActionResult =
  { ok: true; computedAt: string } | { ok: false; rateLimited?: boolean; error: string };

export type DiscoveryBatchActionResult =
  { ok: true; data: DiscoveryPageData } | { ok: false; error: string };

function isPositiveSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/**
 * Adds a suggested Deezer album to the signed-in user's listen queue.
 * Imports the album on demand via `importOrGetAlbumByDeezerId`, and only attaches
 * `recommended_by` when the saved discovery snapshot verifies it came from a friend.
 */
export async function addDiscoveryAlbumToQueueAction(
  deezerAlbumId: number,
): Promise<DiscoveryQueueActionResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'discover');
  const tCommon = getTranslator(locale, 'common');

  if (!isPositiveSafeInt(deezerAlbumId)) {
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
    return { ok: false, error: t('errQueueAuthRequired') };
  }

  // Verify friend attribution strictly from the user's saved snapshot (never from client input).
  let recommendedBy: string | null = null;
  const { data: snapshot } = await supabase
    .from('discovery_snapshots')
    .select('candidates')
    .eq('user_id', user.id)
    .maybeSingle();

  if (snapshot) {
    const pool = parseDiscoveryPool(snapshot.candidates);
    const match = pool.find((candidate) => candidate.deezerAlbumId === deezerAlbumId);
    if (
      match &&
      match.source === 'friend' &&
      isUuid(match.reason.friendId) &&
      match.reason.friendId !== user.id
    ) {
      recommendedBy = match.reason.friendId;
    }
  }

  const result = await importAndQueueDeezerAlbum(supabase, {
    userId: user.id,
    deezerAlbumId,
    recommendedBy,
  });
  if (!result.ok) {
    return {
      ok: false,
      error: result.kind === 'import' && result.message ? result.message : t('errQueueAddFailed'),
    };
  }

  revalidatePath('/descobrir');
  revalidatePath('/fila');
  revalidatePath('/');

  return { ok: true, albumId: result.albumId, added: result.added };
}

/**
 * Records `'known'` or `'dislike'` feedback on a suggested Deezer album for the signed-in user.
 */
export async function submitDiscoveryFeedbackAction(
  deezerAlbumId: number,
  kind: DiscoveryFeedbackKind,
  deezerArtistId?: number | null,
): Promise<DiscoveryFeedbackActionResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'discover');
  const tCommon = getTranslator(locale, 'common');

  if (!isPositiveSafeInt(deezerAlbumId)) {
    return { ok: false, error: t('errInvalidAlbum') };
  }

  if (kind !== 'known' && kind !== 'dislike') {
    return { ok: false, error: t('errInvalidAction') };
  }

  if (
    deezerArtistId !== undefined &&
    deezerArtistId !== null &&
    !isPositiveSafeInt(deezerArtistId)
  ) {
    return { ok: false, error: t('errInvalidArtist') };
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
    return { ok: false, error: t('errFeedbackAuthRequired') };
  }

  let resolvedArtistId: number | null = deezerArtistId ?? null;
  if (resolvedArtistId === null) {
    const { data: snapshot } = await supabase
      .from('discovery_snapshots')
      .select('candidates')
      .eq('user_id', user.id)
      .maybeSingle();

    if (snapshot) {
      const pool = parseDiscoveryPool(snapshot.candidates);
      const match = pool.find((candidate) => candidate.deezerAlbumId === deezerAlbumId);
      if (match && match.deezerArtistId !== null) {
        resolvedArtistId = match.deezerArtistId;
      }
    }
  }

  const { error: upsertError } = await supabase.from('discovery_feedback').upsert(
    {
      user_id: user.id,
      deezer_album_id: deezerAlbumId,
      deezer_artist_id: resolvedArtistId,
      kind,
    },
    { onConflict: 'user_id,deezer_album_id' },
  );

  if (upsertError) {
    return {
      ok: false,
      error: t('errFeedbackSaveFailed'),
    };
  }

  revalidatePath('/descobrir');
  revalidatePath('/');

  return { ok: true };
}

/**
 * Forces a fresh discovery snapshot computation, rate-limited to at most once every 10 minutes
 * per user based on `discovery_snapshots.computed_at`.
 */
export async function refreshDiscoverySnapshotAction(): Promise<DiscoveryRefreshActionResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'discover');
  const tCommon = getTranslator(locale, 'common');

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: tCommon('serviceUnavailable') };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: t('errRefreshAuthRequired') };
  }

  const { data: snapshot } = await supabase
    .from('discovery_snapshots')
    .select('computed_at')
    .eq('user_id', user.id)
    .maybeSingle();

  const remainingMinutes = getManualRefreshRemainingMinutes(snapshot?.computed_at);
  if (remainingMinutes > 0) {
    return {
      ok: false,
      rateLimited: true,
      error: t('errRefreshCooldown', { count: remainingMinutes }),
    };
  }

  const result = await computeAndSaveDiscoverySnapshot(supabase, user.id);
  if (result.status === 'insufficient_reviews') {
    return {
      ok: false,
      error: t('insufficientReviews'),
    };
  }

  if (result.status === 'deezer_error') {
    return {
      ok: false,
      error: t('deezerError'),
    };
  }

  revalidatePath('/descobrir');
  revalidatePath('/');

  return { ok: true, computedAt: result.computedAt };
}

/**
 * Removes `'known'` or `'dislike'` feedback on a suggested Deezer album for the signed-in user,
 * only when the existing row matches the given `kind`.
 */
export async function undoDiscoveryFeedbackAction(
  deezerAlbumId: number,
  kind: DiscoveryFeedbackKind,
): Promise<DiscoveryFeedbackActionResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'discover');
  const tCommon = getTranslator(locale, 'common');

  if (!isPositiveSafeInt(deezerAlbumId)) {
    return { ok: false, error: t('errInvalidAlbum') };
  }

  if (kind !== 'known' && kind !== 'dislike') {
    return { ok: false, error: t('errInvalidAction') };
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
    return { ok: false, error: t('errFeedbackAuthRequired') };
  }

  const { error: deleteError } = await supabase
    .from('discovery_feedback')
    .delete()
    .eq('user_id', user.id)
    .eq('deezer_album_id', deezerAlbumId)
    .eq('kind', kind);

  if (deleteError) {
    return {
      ok: false,
      error: t('errFeedbackUndoFailed'),
    };
  }

  revalidatePath('/descobrir');
  revalidatePath('/');

  return { ok: true };
}

/**
 * Reloads the discovery ranking for the given level from the existing snapshot
 * (without recomputing the snapshot and without the 10-minute refresh cooldown).
 */
export async function loadDiscoveryBatchAction(
  level: DiscoveryLevel,
): Promise<DiscoveryBatchActionResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'discover');
  const tCommon = getTranslator(locale, 'common');

  const safeLevel = parseDiscoveryLevel(level);
  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: tCommon('serviceUnavailable') };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: t('errRefreshAuthRequired') };
  }

  const data = await loadDiscoveryPageData(supabase, user.id, safeLevel);
  return { ok: true, data };
}
