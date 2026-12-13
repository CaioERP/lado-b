'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOP_POSITIONS = [1, 2, 3, 4] as const;

export type TopAlbumActionResult =
  | { ok: true; position: number | null }
  | { ok: false; error: string };

export async function pinTopAlbumAction(albumId: string): Promise<TopAlbumActionResult> {
  if (!UUID_REGEX.test(albumId)) {
    return { ok: false, error: 'Disco inválido.' };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: 'Serviço indisponível no momento. Tente novamente.' };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: 'Entre na sua conta para atualizar seu Top 4.' };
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
    return { ok: false, error: 'Avalie este disco antes de fixá-lo no seu Top 4.' };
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
      error: 'Seu Top 4 já está cheio. Remova um disco no perfil para abrir espaço.',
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
        error: 'Seu Top 4 mudou enquanto você clicava. Atualize a página e tente de novo.',
      };
    }

    return { ok: false, error: 'Não foi possível fixar este disco no Top 4 agora.' };
  }

  revalidatePath(`/album/${albumId}`);
  if (viewerProfile?.username) {
    revalidatePath(`/u/${viewerProfile.username}`);
  }

  return { ok: true, position: freePosition };
}

export async function unpinTopAlbumAction(albumId: string): Promise<TopAlbumActionResult> {
  if (!UUID_REGEX.test(albumId)) {
    return { ok: false, error: 'Disco inválido.' };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: 'Serviço indisponível no momento. Tente novamente.' };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: 'Entre na sua conta para atualizar seu Top 4.' };
  }

  const { error: deleteError } = await supabase
    .from('profile_top_albums')
    .delete()
    .eq('user_id', user.id)
    .eq('album_id', albumId);

  if (deleteError) {
    return { ok: false, error: 'Não foi possível remover este disco do Top 4 agora.' };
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
