'use server';

import { revalidateAfterReviewChange } from '@/lib/actions/revalidate';
import { requireActionUser } from '@/lib/actions/session';
import { isUuid } from '@/lib/data/albums';
import {
  diffMentionedUserIds,
  extractReviewMentionIds,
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

  if (!isUuid(input.albumId)) {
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
  if (favoriteTrackId && !isUuid(favoriteTrackId)) {
    return { ok: false, error: t('errInvalidFavoriteTrack') };
  }

  const auth = await requireActionUser(locale, t('errSaveSession'));
  if (!auth.ok) {
    return auth;
  }
  const { supabase, user } = auth;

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

  // Saves the review and replaces its quick tags in one DB transaction under RLS.
  const { data: savedRows, error: saveError } = await supabase.rpc('save_review', {
    p_album_id: input.albumId,
    p_score: score,
    // supabase gen types marks nullable SQL parameters as non-null string.
    p_body: persistedBody as string,
    p_favorite_track_id: favoriteTrackId as string,
    p_tags: tagsResult.value,
  });

  const savedReview = Array.isArray(savedRows) ? savedRows[0] : null;
  if (saveError || !savedReview) {
    return {
      ok: false,
      error: mapReviewDbError(saveError?.code, saveError?.message ?? '', locale),
    };
  }

  // Rating an album for the first time takes it out of the listen queue. Editing a rating leaves
  // the queue alone: saving a rated album again is how someone marks "quero reouvir". A failure
  // here is non-fatal, the review is already saved.
  if (savedReview.is_first) {
    await supabase
      .from('listen_queue')
      .delete()
      .eq('user_id', user.id)
      .eq('album_id', input.albumId);
  }

  // Sync @pessoa mentions for blind-safe notifications (mention failures are intentionally ignored).
  const { data: existingMentions, error: existingMentionsError } = await supabase
    .from('review_mentions')
    .select('mentioned_user_id')
    .eq('review_id', savedReview.review_id);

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
        .eq('review_id', savedReview.review_id)
        .in('mentioned_user_id', toDelete);
    }

    if (toInsert.length > 0) {
      await supabase.from('review_mentions').insert(
        toInsert.map((mentionedUserId) => ({
          review_id: savedReview.review_id,
          mentioned_user_id: mentionedUserId,
        })),
      );
    }
  }

  const { data: viewerProfile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  revalidateAfterReviewChange({
    albumId: input.albumId,
    username: viewerProfile?.username ?? null,
  });

  return {
    ok: true,
    reviewId: savedReview.review_id,
    notice: input.isEditing ? t('noticeUpdated') : t('noticePublished'),
    savedBody: persistedBody,
  };
}

export async function deleteReviewAction(albumId: string): Promise<DeleteReviewResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'review');

  if (!isUuid(albumId)) {
    return { ok: false, error: t('errInvalidAlbum') };
  }

  const auth = await requireActionUser(locale, t('errDeleteSession'));
  if (!auth.ok) {
    return auth;
  }
  const { supabase, user } = auth;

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

  revalidateAfterReviewChange({
    albumId,
    username: viewerProfile?.username ?? null,
  });

  return { ok: true, notice: t('noticeDeleted') };
}
