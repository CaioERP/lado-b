'use server';

import { revalidatePath } from 'next/cache';
import { validateReviewBody, validateReviewTags } from '@/lib/domain/review';
import { parseScoreInput } from '@/lib/domain/score';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SaveReviewInput {
  albumId: string;
  score: number | string;
  body: string;
  favoriteTrackId: string | null;
  tags: string[];
  isEditing: boolean;
}

export type SaveReviewResult =
  { ok: true; reviewId: string; notice: string } | { ok: false; error: string };

export type DeleteReviewResult = { ok: true; notice: string } | { ok: false; error: string };

function mapReviewDbError(code: string | undefined, message: string, locale: Locale): string {
  const t = getTranslator(locale, 'review');

  if (code === '23514') {
    if (message.includes('reviews_score_step_check')) {
      return t('errScoreRange');
    }
    if (message.includes('reviews_body_length_check')) {
      return t('errBodyTooLong', { max: 5000 });
    }
    if (message.includes('review_tags_allowed_check')) {
      return t('errInvalidTagGeneric');
    }
  }

  if (code === '23503') {
    if (message.includes('reviews_favorite_track_same_album_fkey')) {
      return t('errFavoriteTrackNotInAlbum');
    }
    return t('errAlbumNotFound');
  }

  return t('errSaveGeneric');
}

export async function saveReviewAction(input: SaveReviewInput): Promise<SaveReviewResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'review');
  const tCommon = getTranslator(locale, 'common');

  if (!UUID_REGEX.test(input.albumId)) {
    return { ok: false, error: t('errInvalidAlbum') };
  }

  const score = parseScoreInput(input.score);
  if (score === null) {
    return { ok: false, error: t('errScoreRange') };
  }

  const bodyResult = validateReviewBody(input.body, locale);
  if (!bodyResult.ok) {
    return { ok: false, error: bodyResult.error };
  }

  const tagsResult = validateReviewTags(input.tags, locale);
  if (!tagsResult.ok) {
    return { ok: false, error: tagsResult.error };
  }

  const favoriteTrackId = input.favoriteTrackId?.trim() || null;
  if (favoriteTrackId && !UUID_REGEX.test(favoriteTrackId)) {
    return { ok: false, error: t('errInvalidFavoriteTrack') };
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
    return { ok: false, error: t('errSaveSession') };
  }

  const { data: savedReview, error: upsertError } = await supabase
    .from('reviews')
    .upsert(
      {
        user_id: user.id,
        album_id: input.albumId,
        score,
        body: bodyResult.value,
        favorite_track_id: favoriteTrackId,
      },
      { onConflict: 'user_id,album_id' },
    )
    .select('id')
    .single();

  if (upsertError || !savedReview) {
    return {
      ok: false,
      error: mapReviewDbError(upsertError?.code, upsertError?.message ?? '', locale),
    };
  }

  // Sync quick tags for this review.
  const { error: deleteTagsError } = await supabase
    .from('review_tags')
    .delete()
    .eq('review_id', savedReview.id);

  if (deleteTagsError) {
    return { ok: false, error: t('errTagsUpdateFailed') };
  }

  if (tagsResult.value.length > 0) {
    const { error: insertTagsError } = await supabase.from('review_tags').insert(
      tagsResult.value.map((tag) => ({
        review_id: savedReview.id,
        tag,
      })),
    );

    if (insertTagsError) {
      return {
        ok: false,
        error: mapReviewDbError(insertTagsError.code, insertTagsError.message, locale),
      };
    }
  }

  const { data: viewerProfile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  revalidatePath('/');
  revalidatePath(`/album/${input.albumId}`);
  revalidatePath('/buscar');
  revalidatePath('/fila');
  revalidatePath('/grupos', 'layout');
  if (viewerProfile?.username) {
    revalidatePath(`/u/${viewerProfile.username}`);
  }

  return {
    ok: true,
    reviewId: savedReview.id,
    notice: input.isEditing ? t('noticeUpdated') : t('noticePublished'),
  };
}

export async function deleteReviewAction(albumId: string): Promise<DeleteReviewResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'review');
  const tCommon = getTranslator(locale, 'common');

  if (!UUID_REGEX.test(albumId)) {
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
    return { ok: false, error: t('errDeleteSession') };
  }

  const { error: deleteError } = await supabase
    .from('reviews')
    .delete()
    .eq('user_id', user.id)
    .eq('album_id', albumId);

  if (deleteError) {
    return { ok: false, error: t('errDeleteGeneric') };
  }

  // Keep Top 4 consistent with reviewed albums.
  await supabase.from('profile_top_albums').delete().eq('user_id', user.id).eq('album_id', albumId);

  const { data: viewerProfile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  revalidatePath('/');
  revalidatePath(`/album/${albumId}`);
  revalidatePath('/buscar');
  revalidatePath('/fila');
  revalidatePath('/grupos', 'layout');
  if (viewerProfile?.username) {
    revalidatePath(`/u/${viewerProfile.username}`);
  }

  return { ok: true, notice: t('noticeDeleted') };
}
