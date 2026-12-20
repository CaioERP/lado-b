'use server';

import { revalidatePath } from 'next/cache';
import { resolveAlbumYear } from '@/lib/domain/album';
import { isTopAlbumsSize, resolveTopAlbumsSize } from '@/lib/domain/top-albums';
import type { PinnableAlbumOption } from '@/lib/domain/top-picker';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TopAlbumActionResult =
  { ok: true; position: number | null } | { ok: false; error: string };

export async function pinTopAlbumAction(albumId: string): Promise<TopAlbumActionResult> {
  const locale = await getLocale();
  const tCommon = getTranslator(locale, 'common');
  const tProfile = getTranslator(locale, 'profile');

  if (!UUID_REGEX.test(albumId)) {
    return { ok: false, error: tProfile('errInvalidAlbum') };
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
    return { ok: false, error: tProfile('errTop4SignIn') };
  }

  const [{ data: existingReview }, { data: currentTop }, { data: viewerProfile }] =
    await Promise.all([
      supabase
        .from('reviews')
        .select('id')
        .eq('user_id', user.id)
        .eq('album_id', albumId)
        .maybeSingle(),
      supabase
        .from('profile_top_albums')
        .select('album_id, position')
        .eq('user_id', user.id)
        .order('position', { ascending: true }),
      supabase.from('profiles').select('username, top_albums_size').eq('id', user.id).maybeSingle(),
    ]);

  if (!existingReview) {
    return { ok: false, error: tProfile('errTop4RateFirst') };
  }

  const topList = currentTop ?? [];
  const alreadyPinned = topList.find((row) => row.album_id === albumId);
  if (alreadyPinned) {
    return { ok: true, position: alreadyPinned.position };
  }

  const size = resolveTopAlbumsSize(viewerProfile?.top_albums_size);
  const usedPositions = new Set(topList.map((row) => row.position));
  let freePosition: number | null = null;
  for (let pos = 1; pos <= size; pos += 1) {
    if (!usedPositions.has(pos)) {
      freePosition = pos;
      break;
    }
  }

  if (!freePosition) {
    return {
      ok: false,
      error: tProfile('errTopFull', { size }),
    };
  }

  const { error: insertError } = await supabase.from('profile_top_albums').insert({
    user_id: user.id,
    album_id: albumId,
    position: freePosition,
  });

  if (insertError) {
    if (insertError.code === '23505') {
      return {
        ok: false,
        error: tProfile('errTop4Conflict'),
      };
    }

    return { ok: false, error: tProfile('errTop4PinFailed') };
  }

  revalidatePath(`/album/${albumId}`);
  if (viewerProfile?.username) {
    revalidatePath(`/u/${viewerProfile.username}`);
  }

  return { ok: true, position: freePosition };
}

export async function unpinTopAlbumAction(albumId: string): Promise<TopAlbumActionResult> {
  const locale = await getLocale();
  const tCommon = getTranslator(locale, 'common');
  const tProfile = getTranslator(locale, 'profile');

  if (!UUID_REGEX.test(albumId)) {
    return { ok: false, error: tProfile('errInvalidAlbum') };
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
    return { ok: false, error: tProfile('errTop4SignIn') };
  }

  const { error: deleteError } = await supabase
    .from('profile_top_albums')
    .delete()
    .eq('user_id', user.id)
    .eq('album_id', albumId);

  if (deleteError) {
    return { ok: false, error: tProfile('errTop4UnpinFailed') };
  }

  const { data: viewerProfile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  revalidatePath(`/album/${albumId}`);
  if (viewerProfile?.username) {
    revalidatePath(`/u/${viewerProfile.username}`);
  }

  return { ok: true, position: null };
}

export async function setTopAlbumsSizeAction(size: number): Promise<TopAlbumActionResult> {
  const locale = await getLocale();
  const tCommon = getTranslator(locale, 'common');
  const tProfile = getTranslator(locale, 'profile');

  if (!isTopAlbumsSize(size)) {
    return { ok: false, error: tProfile('errTopSizeInvalid') };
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
    return { ok: false, error: tProfile('errTop4SignIn') };
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ top_albums_size: size })
    .eq('id', user.id);

  if (updateError) {
    return { ok: false, error: tProfile('errTopSizeFailed') };
  }

  const { data: viewerProfile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  revalidatePath('/perfil/editar');
  if (viewerProfile?.username) {
    revalidatePath(`/u/${viewerProfile.username}`);
  }

  return { ok: true, position: null };
}

export async function listPinnableTopAlbumsAction(): Promise<
  { ok: true; items: PinnableAlbumOption[] } | { ok: false; error: string }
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
    return { ok: false, error: tProfile('errTop4SignIn') };
  }

  const { data, error } = await supabase
    .from('reviews')
    .select(
      'album_id, score, created_at, album:albums!reviews_album_id_fkey(id, title, artist, year, original_year, cover_url)',
    )
    .eq('user_id', user.id)
    .order('score', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    return { ok: false, error: tProfile('errTopPickerLoadFailed') };
  }

  const seen = new Set<string>();
  const items: PinnableAlbumOption[] = [];

  for (const row of data ?? []) {
    if (!row.album || seen.has(row.album_id)) {
      continue;
    }
    seen.add(row.album_id);

    items.push({
      albumId: row.album.id,
      title: row.album.title,
      artist: row.album.artist,
      year: resolveAlbumYear(row.album),
      coverUrl: row.album.cover_url,
      score: Number(row.score),
    });
  }

  return { ok: true, items };
}
