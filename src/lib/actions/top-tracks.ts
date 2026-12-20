'use server';

import { revalidatePath } from 'next/cache';
import type { PinnableTrackOption } from '@/lib/domain/top-picker';
import { isTopTracksMode, TOP_TRACKS_SIZE, type TopTracksMode } from '@/lib/domain/top-tracks';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TopTrackActionResult = { ok: true } | { ok: false; error: string };

export async function pinTopTrackAction(trackId: string): Promise<TopTrackActionResult> {
  const locale = await getLocale();
  const tCommon = getTranslator(locale, 'common');
  const tProfile = getTranslator(locale, 'profile');

  if (!UUID_REGEX.test(trackId)) {
    return { ok: false, error: tProfile('errInvalidTrack') };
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
    return { ok: false, error: tProfile('errTopTracksSignIn') };
  }

  const [{ data: existingRating }, { data: currentTop }, { data: viewerProfile }] =
    await Promise.all([
      supabase
        .from('track_ratings')
        .select('album_id')
        .eq('user_id', user.id)
        .eq('track_id', trackId)
        .maybeSingle(),
      supabase
        .from('profile_top_tracks')
        .select('track_id, position')
        .eq('user_id', user.id)
        .order('position', { ascending: true }),
      supabase.from('profiles').select('username, top_tracks_mode').eq('id', user.id).maybeSingle(),
    ]);

  if (!existingRating) {
    return { ok: false, error: tProfile('errTopTracksRateFirst') };
  }

  const topList = currentTop ?? [];
  const alreadyPinned = topList.find((row) => row.track_id === trackId);

  if (!alreadyPinned) {
    const usedPositions = new Set(topList.map((row) => row.position));
    let freePosition: number | null = null;
    for (let pos = 1; pos <= TOP_TRACKS_SIZE; pos += 1) {
      if (!usedPositions.has(pos)) {
        freePosition = pos;
        break;
      }
    }

    if (!freePosition) {
      return { ok: false, error: tProfile('errTopTracksFull') };
    }

    const { error: insertError } = await supabase.from('profile_top_tracks').insert({
      user_id: user.id,
      position: freePosition,
      track_id: trackId,
      album_id: existingRating.album_id,
    });

    if (insertError) {
      if (insertError.code === '23505') {
        return { ok: false, error: tProfile('errTopTracksConflict') };
      }
      return { ok: false, error: tProfile('errTopTracksPinFailed') };
    }
  }

  if (viewerProfile?.top_tracks_mode !== 'manual') {
    await supabase.from('profiles').update({ top_tracks_mode: 'manual' }).eq('id', user.id);
  }

  revalidatePath(`/album/${existingRating.album_id}`);
  if (viewerProfile?.username) {
    revalidatePath(`/u/${viewerProfile.username}`);
  }

  return { ok: true };
}

export async function unpinTopTrackAction(trackId: string): Promise<TopTrackActionResult> {
  const locale = await getLocale();
  const tCommon = getTranslator(locale, 'common');
  const tProfile = getTranslator(locale, 'profile');

  if (!UUID_REGEX.test(trackId)) {
    return { ok: false, error: tProfile('errInvalidTrack') };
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
    return { ok: false, error: tProfile('errTopTracksSignIn') };
  }

  const [{ data: existingRow }, { data: viewerProfile }] = await Promise.all([
    supabase
      .from('profile_top_tracks')
      .select('album_id')
      .eq('user_id', user.id)
      .eq('track_id', trackId)
      .maybeSingle(),
    supabase.from('profiles').select('username').eq('id', user.id).maybeSingle(),
  ]);

  const { error: deleteError } = await supabase
    .from('profile_top_tracks')
    .delete()
    .eq('user_id', user.id)
    .eq('track_id', trackId);

  if (deleteError) {
    return { ok: false, error: tProfile('errTopTracksUnpinFailed') };
  }

  if (existingRow?.album_id) {
    revalidatePath(`/album/${existingRow.album_id}`);
  }
  if (viewerProfile?.username) {
    revalidatePath(`/u/${viewerProfile.username}`);
  }

  return { ok: true };
}

export async function setTopTracksModeAction(mode: TopTracksMode): Promise<TopTrackActionResult> {
  const locale = await getLocale();
  const tCommon = getTranslator(locale, 'common');
  const tProfile = getTranslator(locale, 'profile');

  if (!isTopTracksMode(mode)) {
    return { ok: false, error: tProfile('errTopTracksModeInvalid') };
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
    return { ok: false, error: tProfile('errTopTracksSignIn') };
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ top_tracks_mode: mode })
    .eq('id', user.id);

  if (updateError) {
    return { ok: false, error: tProfile('errTopTracksModeFailed') };
  }

  const { data: viewerProfile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  if (viewerProfile?.username) {
    revalidatePath(`/u/${viewerProfile.username}`);
  }

  return { ok: true };
}

export async function listPinnableTopTracksAction(): Promise<
  { ok: true; items: PinnableTrackOption[] } | { ok: false; error: string }
> {
  const locale = await getLocale();
  const tCommon = getTranslator(locale, 'common');
  const tProfile = getTranslator(locale, 'profile');

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: tCommon('serviceUnavailable') };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: tProfile('errTopTracksSignIn') };
  }

  const { data, error } = await supabase
    .from('track_ratings')
    .select(
      'track_id, album_id, score, created_at, track:tracks!track_ratings_track_same_album_fkey(id, title), album:albums!track_ratings_album_id_fkey(id, title, artist, cover_url)',
    )
    .eq('user_id', user.id)
    .order('score', { ascending: false })
    .order('created_at', { ascending: false })
    .order('track_id', { ascending: true })
    .limit(1000);

  if (error) {
    return { ok: false, error: tProfile('errTopPickerLoadFailed') };
  }

  const seen = new Set<string>();
  const items: PinnableTrackOption[] = [];

  for (const row of data ?? []) {
    if (!row.track || !row.album || seen.has(row.track_id)) {
      continue;
    }
    seen.add(row.track_id);

    items.push({
      trackId: row.track.id,
      albumId: row.album.id,
      title: formatTrackDisplayTitle(row.track.title),
      artist: row.album.artist,
      albumTitle: row.album.title,
      coverUrl: row.album.cover_url,
      score: Number(row.score),
    });
  }

  return { ok: true, items };
}
