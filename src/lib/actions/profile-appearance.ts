'use server';

import type { SupabaseClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import {
  bannerFileNameFromPath,
  BANNER_PHOTO_MAX_BYTES,
  isAllowedBannerPhotoMime,
  isBannerFileName,
  isUuidString,
  validateAppearanceInput,
  type AppearanceField,
  type AppearanceValues,
} from '@/lib/domain/profile-appearance';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';
import { createClient } from '@/lib/supabase/server';

export type ProfileAppearanceResult =
  { ok: true; username: string | null } | { ok: false; error: string; field?: AppearanceField };

export type PinReviewResult =
  { ok: true; pinnedReviewId: string | null } | { ok: false; error: string };

const BUCKET = 'avatars';

type LookTranslator = ReturnType<typeof getTranslator<'profileLook'>>;

function fieldError(field: AppearanceField, t: LookTranslator): string {
  switch (field) {
    case 'banner_album_id':
      return t('errBannerAlbumRequired');
    case 'banner_photo_path':
      return t('photoErrNeeded');
    default:
      return t('errInvalid');
  }
}

function mapDbError(
  error: { code?: string; message: string },
  t: LookTranslator,
): { error: string; field?: AppearanceField } {
  if (error.code === '23514') {
    if (error.message.includes('profiles_pinned_review_owner_check')) {
      return { error: t('errPinnedNotYours'), field: 'pinned_review_id' };
    }
    if (error.message.includes('profiles_banner_album_reviewed_check')) {
      return { error: t('errBannerAlbumNotReviewed'), field: 'banner_album_id' };
    }
    return { error: t('errInvalid') };
  }
  return { error: t('errSaveFailed') };
}

/**
 * The uploaded file must exist in the user's own folder and be a small jpg/png/webp. The client
 * checks the same rules, the bucket enforces them too; this is the server-side check. A file
 * that fails is deleted so it does not linger.
 */
async function checkBannerObject(
  supabase: SupabaseClient<Database>,
  userId: string,
  path: string,
): Promise<'ok' | 'missing' | 'invalid'> {
  const name = bannerFileNameFromPath(path);
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .list(userId, { limit: 20, search: name });
  if (error) {
    return 'missing';
  }

  const object = (data ?? []).find((item) => item.name === name);
  if (!object) {
    return 'missing';
  }

  const metadata = (object.metadata ?? {}) as { size?: unknown; mimetype?: unknown };
  const size = Number(metadata.size);
  const mime = typeof metadata.mimetype === 'string' ? metadata.mimetype : null;
  if (!isAllowedBannerPhotoMime(mime) || !(size > 0 && size <= BANNER_PHOTO_MAX_BYTES)) {
    await supabase.storage.from(BUCKET).remove([path]);
    return 'invalid';
  }

  return 'ok';
}

/** Deletes every banner file in the user's folder except the one in use (best effort). */
async function removeStaleBannerFiles(
  supabase: SupabaseClient<Database>,
  userId: string,
  keepPath: string | null,
): Promise<void> {
  try {
    const keepName = keepPath ? bannerFileNameFromPath(keepPath) : null;
    const { data } = await supabase.storage
      .from(BUCKET)
      .list(userId, { limit: 100, search: 'banner-' });
    const stale = (data ?? [])
      .map((item) => item.name)
      .filter((name) => isBannerFileName(name) && name !== keepName)
      .map((name) => `${userId}/${name}`);
    if (stale.length > 0) {
      await supabase.storage.from(BUCKET).remove(stale);
    }
  } catch {
    // Cleanup is best effort: the next save tries again.
  }
}

/**
 * Saves everything the Personalizar screen edits in one go. Nothing is trusted from the client:
 * the payload is validated (modes, palette, UUIDs, own-folder photo path, section keys), the
 * review/album ownership is checked against the signed-in user, and the DB trigger is the last
 * line of defense.
 */
export async function saveProfileAppearanceAction(
  input: unknown,
): Promise<ProfileAppearanceResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'profileLook');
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
    return { ok: false, error: t('errSessionExpired') };
  }

  const validation = validateAppearanceInput(input, user.id);
  if (!validation.ok) {
    return { ok: false, error: fieldError(validation.field, t), field: validation.field };
  }
  const values: AppearanceValues = validation.value;

  const { data: current } = await supabase
    .from('profiles')
    .select('username, banner_photo_path, now_playing_album_id, now_playing_set_at')
    .eq('id', user.id)
    .maybeSingle();
  if (!current) {
    return { ok: false, error: t('errSaveFailed') };
  }

  // Ownership checks (friendly messages; the DB trigger repeats them as a safety net).
  if (values.pinnedReviewId) {
    const { data: ownReview } = await supabase
      .from('reviews')
      .select('id')
      .eq('id', values.pinnedReviewId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (!ownReview) {
      return { ok: false, error: t('errPinnedNotYours'), field: 'pinned_review_id' };
    }
  }

  if (values.bannerMode === 'capa' && values.bannerAlbumId) {
    const { data: ownAlbumReview } = await supabase
      .from('reviews')
      .select('id')
      .eq('album_id', values.bannerAlbumId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (!ownAlbumReview) {
      return { ok: false, error: t('errBannerAlbumNotReviewed'), field: 'banner_album_id' };
    }
  }

  if (values.nowPlayingAlbumId && values.nowPlayingAlbumId !== current.now_playing_album_id) {
    const { data: album } = await supabase
      .from('albums')
      .select('id')
      .eq('id', values.nowPlayingAlbumId)
      .maybeSingle();
    if (!album) {
      return { ok: false, error: t('errNowPlayingMissing'), field: 'now_playing_album_id' };
    }
  }

  // A newly uploaded banner photo is verified before it is saved.
  if (values.bannerPhotoPath && values.bannerPhotoPath !== current.banner_photo_path) {
    const check = await checkBannerObject(supabase, user.id, values.bannerPhotoPath);
    if (check === 'missing') {
      return { ok: false, error: t('errBannerPhotoMissing'), field: 'banner_photo_path' };
    }
    if (check === 'invalid') {
      return { ok: false, error: t('errBannerPhotoInvalid'), field: 'banner_photo_path' };
    }
  }

  // "Ouvindo agora" restarts its 7 days only when the pick changes.
  let nowPlayingSetAt: string | null | undefined;
  if (!values.nowPlayingAlbumId) {
    nowPlayingSetAt = null;
  } else if (
    values.nowPlayingAlbumId !== current.now_playing_album_id ||
    !current.now_playing_set_at
  ) {
    nowPlayingSetAt = new Date().toISOString();
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update({
      banner_mode: values.bannerMode,
      banner_color: values.bannerColor,
      banner_pattern: values.bannerPattern,
      banner_album_id: values.bannerAlbumId,
      banner_photo_path: values.bannerPhotoPath,
      pinned_review_id: values.pinnedReviewId,
      now_playing_album_id: values.nowPlayingAlbumId,
      ...(nowPlayingSetAt !== undefined ? { now_playing_set_at: nowPlayingSetAt } : {}),
      section_order: values.sectionOrder,
      hidden_sections: values.hiddenSections,
    })
    .eq('id', user.id);

  if (updateError) {
    return { ok: false, ...mapDbError(updateError, t) };
  }

  // The previous banner file (replaced or removed) and any abandoned upload go away.
  await removeStaleBannerFiles(supabase, user.id, values.bannerPhotoPath);

  revalidatePath('/perfil/personalizar');
  if (current.username) {
    revalidatePath(`/u/${current.username}`);
  }

  return { ok: true, username: current.username ?? null };
}

/** "Fixar no perfil" / "Desafixar" on a review of the signed-in user. */
export async function setPinnedReviewAction(reviewId: string | null): Promise<PinReviewResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'profileLook');
  const tCommon = getTranslator(locale, 'common');
  const failure = reviewId === null ? t('errUnpinFailed') : t('errPinFailed');

  if (reviewId !== null && !isUuidString(reviewId)) {
    return { ok: false, error: t('errInvalid') };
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
    return { ok: false, error: t('errSessionExpired') };
  }

  if (reviewId !== null) {
    const { data: ownReview } = await supabase
      .from('reviews')
      .select('id')
      .eq('id', reviewId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (!ownReview) {
      return { ok: false, error: t('errPinnedNotYours') };
    }
  }

  const { data: updated, error: updateError } = await supabase
    .from('profiles')
    .update({ pinned_review_id: reviewId })
    .eq('id', user.id)
    .select('username, pinned_review_id')
    .maybeSingle();

  if (updateError || !updated) {
    return { ok: false, error: failure };
  }

  revalidatePath('/perfil/personalizar');
  if (updated.username) {
    revalidatePath(`/u/${updated.username}`);
  }

  return { ok: true, pinnedReviewId: updated.pinned_review_id };
}
