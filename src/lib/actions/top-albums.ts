'use server';

import { revalidatePath } from 'next/cache';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOP_POSITIONS = [1, 2, 3, 4] as const;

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
      supabase.from('profiles').select('username').eq('id', user.id).maybeSingle(),
    ]);

  if (!existingReview) {
    return { ok: false, error: tProfile('errTop4RateFirst') };
  }

  const topList = currentTop ?? [];
  const alreadyPinned = topList.find((row) => row.album_id === albumId);
  if (alreadyPinned) {
    return { ok: true, position: alreadyPinned.position };
  }

  const usedPositions = new Set(topList.map((row) => row.position));
  const freePosition = TOP_POSITIONS.find((pos) => !usedPositions.has(pos));

  if (!freePosition) {
    return {
      ok: false,
      error: tProfile('errTop4Full'),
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
