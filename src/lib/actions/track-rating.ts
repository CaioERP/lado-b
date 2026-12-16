'use server';

import { revalidatePath } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parseScoreInput } from '@/lib/domain/score';
import { deriveViewerFavoriteTrack } from '@/lib/domain/track-rating';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';
import { createClient } from '@/lib/supabase/server';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Keeps `reviews.favorite_track_id` synced with the viewer's highest-rated track whenever
 * they already have a review on this album (without deleting legacy manual picks unless
 * that specific track's rating was explicitly removed).
 */
async function syncReviewFavoriteTrackFromRatings(
  supabase: SupabaseClient<Database>,
  userId: string,
  albumId: string,
  removedTrackId?: string,
): Promise<void> {
  const { data: review } = await supabase
    .from('reviews')
    .select('id, favorite_track_id')
    .eq('user_id', userId)
    .eq('album_id', albumId)
    .maybeSingle();

  if (!review) {
    return;
  }

  const { data: ratingRows } = await supabase
    .from('track_ratings')
    .select(
      'track_id, score, track:tracks!track_ratings_track_same_album_fkey(id, title, disc_number, position)',
    )
    .eq('user_id', userId)
    .eq('album_id', albumId);

  const tracks = [];
  const scores: Record<string, number> = {};
  for (const row of ratingRows ?? []) {
    if (!row.track) {
      continue;
    }
    tracks.push({
      id: row.track.id,
      title: row.track.title,
      discNumber: row.track.disc_number,
      position: row.track.position,
    });
    scores[row.track.id] = Number(row.score);
  }

  const derived = deriveViewerFavoriteTrack(tracks, scores);
  const nextFavoriteTrackId = derived
    ? derived.trackId
    : removedTrackId && review.favorite_track_id === removedTrackId
      ? null
      : review.favorite_track_id;

  if (nextFavoriteTrackId !== review.favorite_track_id) {
    await supabase
      .from('reviews')
      .update({ favorite_track_id: nextFavoriteTrackId })
      .eq('id', review.id)
      .eq('user_id', userId);
  }
}

export interface SaveTrackRatingInput {
  albumId: string;
  trackId: string;
  score: number | string;
}

export type SaveTrackRatingResult = { ok: true; score: number } | { ok: false; error: string };

export interface DeleteTrackRatingInput {
  albumId: string;
  trackId: string;
}

export type DeleteTrackRatingResult = { ok: true } | { ok: false; error: string };

function mapTrackRatingDbError(code: string | undefined, message: string, locale: Locale): string {
  const t = getTranslator(locale, 'album');
  if (code === '23514' && message.includes('track_ratings_score_step_check')) {
    return t('errScoreRange');
  }

  if (code === '23503') {
    if (message.includes('track_ratings_track_same_album_fkey')) {
      return t('errTrackNotInAlbum');
    }
    return t('errAlbumOrTrackNotFound');
  }

  return t('errTrackSaveGeneric');
}

export async function saveTrackRatingAction(
  input: SaveTrackRatingInput,
): Promise<SaveTrackRatingResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'album');
  const tCommon = getTranslator(locale, 'common');

  if (!UUID_REGEX.test(input.albumId) || !UUID_REGEX.test(input.trackId)) {
    return { ok: false, error: t('errInvalidTrack') };
  }

  const score = parseScoreInput(input.score);
  if (score === null) {
    return { ok: false, error: t('errScoreRange') };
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
    return { ok: false, error: t('errTrackSaveSession') };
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
      error: mapTrackRatingDbError(upsertError.code, upsertError.message, locale),
    };
  }

  await syncReviewFavoriteTrackFromRatings(supabase, user.id, input.albumId);

  revalidatePath(`/album/${input.albumId}`);
  revalidatePath('/grupos', 'layout');

  return { ok: true, score };
}

export async function deleteTrackRatingAction(
  input: DeleteTrackRatingInput,
): Promise<DeleteTrackRatingResult> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'album');
  const tCommon = getTranslator(locale, 'common');

  if (!UUID_REGEX.test(input.albumId) || !UUID_REGEX.test(input.trackId)) {
    return { ok: false, error: t('errInvalidTrack') };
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
    return { ok: false, error: t('errTrackRemoveSession') };
  }

  const { error: deleteError } = await supabase
    .from('track_ratings')
    .delete()
    .eq('user_id', user.id)
    .eq('track_id', input.trackId)
    .eq('album_id', input.albumId);

  if (deleteError) {
    return { ok: false, error: t('errTrackRemoveGeneric') };
  }

  await supabase
    .from('profile_top_tracks')
    .delete()
    .eq('user_id', user.id)
    .eq('track_id', input.trackId);

  await syncReviewFavoriteTrackFromRatings(supabase, user.id, input.albumId, input.trackId);

  revalidatePath(`/album/${input.albumId}`);
  revalidatePath('/grupos', 'layout');

  return { ok: true };
}
