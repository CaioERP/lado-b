'use server';

import { revalidatePath } from 'next/cache';
import {
  diffMentionedUserIds,
  extractReviewMentionIds,
  isMissingRelationError,
  sanitizeReviewMentionsWithValidTargets,
} from '@/lib/domain/mentions';
import {
  REVIEW_BODY_MAX_LENGTH,
  validateReviewBody,
  validateReviewTags,
} from '@/lib/domain/review';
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
  | { ok: true; reviewId: string; notice: string; savedBody: string | null }
  | { ok: false; error: string };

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

  let persistedBody = bodyResult.value;
  let mentionedUserIds: string[] = [];

  if (persistedBody) {
    const extracted = extractReviewMentionIds([persistedBody]);
    if (
      extracted.userIds.length > 0 ||
      extracted.albumIds.length > 0 ||
      extracted.deezerIds.length > 0
    ) {
      const [validUsersRes, validAlbumsRes, importedDeezerRes] = await Promise.all([
        extracted.userIds.length > 0
          ? supabase
              .from('profiles')
              .select('id')
              .in('id', extracted.userIds)
              .not('username', 'is', null)
          : Promise.resolve({ data: null }),
        extracted.albumIds.length > 0
          ? supabase.from('albums').select('id').in('id', extracted.albumIds)
          : Promise.resolve({ data: null }),
        extracted.deezerIds.length > 0
          ? supabase.from('albums').select('id, deezer_id').in('deezer_id', extracted.deezerIds)
          : Promise.resolve({ data: null }),
      ]);

      const validUserIds = new Set<string>(
        (validUsersRes.data ?? []).map((row) => row.id.toLowerCase()),
      );
      const validAlbumIds = new Set<string>(
        (validAlbumsRes.data ?? []).map((row) => row.id.toLowerCase()),
      );
      const deezerToLocalAlbumId = new Map<number, string>();
      for (const row of importedDeezerRes.data ?? []) {
        deezerToLocalAlbumId.set(row.deezer_id, row.id.toLowerCase());
      }

      const sanitized = sanitizeReviewMentionsWithValidTargets(
        persistedBody,
        validUserIds,
        validAlbumIds,
        deezerToLocalAlbumId,
      );
      persistedBody = sanitized.body.trim() || null;
      mentionedUserIds = sanitized.mentionedUserIds;

      if (persistedBody && persistedBody.length > REVIEW_BODY_MAX_LENGTH) {
        return { ok: false, error: t('errBodyTooLong', { max: REVIEW_BODY_MAX_LENGTH }) };
      }
    }
  }

  // The server decides whether this is the first rating by asking the database; the client's
  // `isEditing` is not trusted. If the lookup fails we assume it is NOT the first, so a transient
  // error never empties someone's queue.
  const { data: existingReview, error: existingReviewError } = await supabase
    .from('reviews')
    .select('id')
    .eq('user_id', user.id)
    .eq('album_id', input.albumId)
    .maybeSingle();
  const isFirstReview = !existingReviewError && existingReview === null;

  const { data: savedReview, error: upsertError } = await supabase
    .from('reviews')
    .upsert(
      {
        user_id: user.id,
        album_id: input.albumId,
        score,
        body: persistedBody,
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

  // Rating an album for the first time takes it out of the listen queue. Editing a rating leaves
  // the queue alone: saving a rated album again is how someone marks "quero reouvir". A failure
  // here is non-fatal, the review is already saved.
  if (isFirstReview) {
    await supabase
      .from('listen_queue')
      .delete()
      .eq('user_id', user.id)
      .eq('album_id', input.albumId);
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

  // Sync @pessoa mentions for blind-safe notifications (graceful if migration not yet applied).
  const { data: existingMentions, error: existingMentionsError } = await supabase
    .from('review_mentions')
    .select('mentioned_user_id')
    .eq('review_id', savedReview.id);

  if (!existingMentionsError) {
    const { toInsert, toDelete } = diffMentionedUserIds(
      (existingMentions ?? []).map((row) => row.mentioned_user_id),
      mentionedUserIds,
      user.id,
    );

    if (toDelete.length > 0) {
      await supabase
        .from('review_mentions')
        .delete()
        .eq('review_id', savedReview.id)
        .in('mentioned_user_id', toDelete);
    }

    if (toInsert.length > 0) {
      const { error: insertMentionsError } = await supabase.from('review_mentions').insert(
        toInsert.map((mentionedUserId) => ({
          review_id: savedReview.id,
          mentioned_user_id: mentionedUserId,
        })),
      );
      if (
        insertMentionsError &&
        !isMissingRelationError(insertMentionsError) &&
        insertMentionsError.code !== '23505'
      ) {
        // Non-fatal: the review itself is already saved.
      }
    }
  } else if (!isMissingRelationError(existingMentionsError)) {
    // Non-fatal: ignore transient mention lookup failure so the saved review still completes.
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
    savedBody: persistedBody,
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
