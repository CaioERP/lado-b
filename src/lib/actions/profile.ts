'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import {
  extractAvatarStoragePath,
  isValidAvatarUrlForUser,
  validateAvatarColor,
  validateBio,
  validateDisplayName,
} from '@/lib/domain/profile';
import {
  resolveTopAlbumsMode,
  validateTopAlbumsMode,
  type TopAlbumsMode,
} from '@/lib/domain/top-albums';
import { buildTourRedirectPath } from '@/lib/domain/tour';
import { isEmailDerivedDisplayName, validateUsername } from '@/lib/domain/username';
import { getSupabaseEnv } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';

export interface OnboardingActionState {
  error?: string;
}

export interface EditProfileActionState {
  error?: string;
  fieldErrors?: {
    display_name?: string;
    username?: string;
    bio?: string;
    avatar_color?: string;
    top_albums_mode?: string;
  };
}

export type SimpleActionResult = { ok: true } | { ok: false; error: string };
export type AvatarActionResult =
  { ok: true; avatarUrl: string | null } | { ok: false; error: string };
export type ProfileVisibilityActionResult =
  { ok: true; isPublic: boolean } | { ok: false; error: string };
export type TopAlbumsModeActionResult =
  { ok: true; mode: TopAlbumsMode } | { ok: false; error: string };

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapProfileSaveError(code: string | undefined, message: string): string {
  if (code === '23505') {
    return 'Esse @username já está em uso. Escolha outro.';
  }

  if (code === '23514') {
    if (message.includes('profiles_username_not_reserved_check')) {
      return 'Esse nome é reservado pelo Lado B. Escolha outro.';
    }
    if (message.includes('profiles_username_format_check')) {
      return 'Use apenas letras minúsculas, números, ponto (.) ou sublinhado (_), entre 3 e 20 caracteres.';
    }
    if (message.includes('profiles_display_name_length_check')) {
      return 'O nome precisa ter entre 1 e 50 caracteres.';
    }
    if (message.includes('profiles_bio_length_check')) {
      return 'A bio pode ter no máximo 160 caracteres.';
    }
    if (message.includes('profiles_avatar_color_check')) {
      return 'Escolha uma das cores disponíveis para o avatar.';
    }
    if (message.includes('profiles_top_albums_mode_check')) {
      return 'Escolha uma opção válida para o seu Top 4.';
    }
  }

  return 'Não foi possível salvar agora. Tente novamente em instantes.';
}

export async function completeOnboardingAction(
  _prevState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  const supabase = await createClient();
  if (!supabase) {
    return { error: 'Serviço indisponível no momento. Tente novamente.' };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/login');
  }

  const rawUsername = String(formData.get('username') ?? '');
  const nextPath = sanitizeNextPath(String(formData.get('next') ?? ''));

  const validation = validateUsername(rawUsername);
  if (!validation.ok) {
    return { error: validation.error };
  }

  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('username, display_name')
    .eq('id', user.id)
    .maybeSingle();

  if (existingProfile?.username) {
    redirect(nextPath);
  }

  // E-mail signups get the e-mail's local part as their name; show the chosen @ instead.
  const onboardingUpdate: { username: string; display_name?: string } = {
    username: validation.value,
  };
  if (isEmailDerivedDisplayName(existingProfile?.display_name, user.email)) {
    onboardingUpdate.display_name = validation.value;
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update(onboardingUpdate)
    .eq('id', user.id);

  if (updateError) {
    return { error: mapProfileSaveError(updateError.code, updateError.message) };
  }

  revalidatePath('/', 'layout');
  revalidatePath(`/u/${validation.value}`);
  redirect(buildTourRedirectPath(nextPath));
}

export async function updateProfileAction(
  _prevState: EditProfileActionState,
  formData: FormData,
): Promise<EditProfileActionState> {
  const supabase = await createClient();
  if (!supabase) {
    return { error: 'Serviço indisponível no momento. Tente novamente.' };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/login');
  }

  const displayNameResult = validateDisplayName(String(formData.get('display_name') ?? ''));
  const usernameResult = validateUsername(String(formData.get('username') ?? ''));
  const bioResult = validateBio(String(formData.get('bio') ?? ''));
  const avatarColorResult = validateAvatarColor(String(formData.get('avatar_color') ?? ''));
  const hasTopAlbumsMode = formData.has('top_albums_mode');
  const topAlbumsModeResult = hasTopAlbumsMode
    ? validateTopAlbumsMode(String(formData.get('top_albums_mode') ?? ''))
    : null;

  const fieldErrors: NonNullable<EditProfileActionState['fieldErrors']> = {};

  if (!displayNameResult.ok) {
    fieldErrors.display_name = displayNameResult.error;
  }
  if (!usernameResult.ok) {
    fieldErrors.username = usernameResult.error;
  }
  if (!bioResult.ok) {
    fieldErrors.bio = bioResult.error;
  }
  if (!avatarColorResult.ok) {
    fieldErrors.avatar_color = avatarColorResult.error;
  }
  if (topAlbumsModeResult && !topAlbumsModeResult.ok) {
    fieldErrors.top_albums_mode = topAlbumsModeResult.error;
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors };
  }

  if (
    !displayNameResult.ok ||
    !usernameResult.ok ||
    !bioResult.ok ||
    !avatarColorResult.ok ||
    (topAlbumsModeResult && !topAlbumsModeResult.ok)
  ) {
    return { error: 'Revise os campos destacados e tente novamente.' };
  }

  const { data: currentProfile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  const previousUsername = currentProfile?.username ?? null;

  const updatePayload: {
    display_name: string;
    username: string;
    bio: string | null;
    avatar_color: string;
    is_public?: boolean;
    top_albums_mode?: TopAlbumsMode;
  } = {
    display_name: displayNameResult.value,
    username: usernameResult.value,
    bio: bioResult.value,
    avatar_color: avatarColorResult.value,
  };

  // Only update is_public if the form explicitly submits it (e.g. hidden + checkbox pair),
  // so forms without the visibility control preserve the user's current setting.
  if (formData.has('is_public')) {
    const rawValues = formData.getAll('is_public').map((value) => String(value).toLowerCase());
    updatePayload.is_public = rawValues.some(
      (value) => value === 'true' || value === 'on' || value === '1',
    );
  }

  if (topAlbumsModeResult?.ok) {
    updatePayload.top_albums_mode = topAlbumsModeResult.value;
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update(updatePayload)
    .eq('id', user.id);

  if (updateError) {
    if (updateError.code === '23505' || updateError.message.includes('profiles_username_')) {
      return {
        fieldErrors: {
          username: mapProfileSaveError(updateError.code, updateError.message),
        },
      };
    }

    return { error: mapProfileSaveError(updateError.code, updateError.message) };
  }

  revalidatePath('/', 'layout');
  revalidatePath('/perfil/editar');
  revalidatePath('/buscar');
  revalidatePath(`/u/${usernameResult.value}`);
  if (previousUsername && previousUsername !== usernameResult.value) {
    revalidatePath(`/u/${previousUsername}`);
  }

  redirect(`/u/${usernameResult.value}`);
}

export async function updateAvatarUrlAction(publicUrl: string): Promise<AvatarActionResult> {
  const supabase = await createClient();
  const env = getSupabaseEnv();
  if (!supabase || !env) {
    return { ok: false, error: 'Serviço indisponível no momento. Tente novamente.' };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: 'Sua sessão expirou. Entre novamente para trocar a foto.' };
  }

  if (!isValidAvatarUrlForUser(publicUrl, env.url, user.id)) {
    return { ok: false, error: 'Endereço da foto inválido. Tente enviar novamente.' };
  }

  const { data: currentProfile } = await supabase
    .from('profiles')
    .select('avatar_url, username')
    .eq('id', user.id)
    .maybeSingle();

  const previousPath = extractAvatarStoragePath(currentProfile?.avatar_url, user.id);
  const newPath = extractAvatarStoragePath(publicUrl, user.id);

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ avatar_url: publicUrl })
    .eq('id', user.id);

  if (updateError) {
    return { ok: false, error: 'Não foi possível atualizar sua foto agora. Tente novamente.' };
  }

  if (previousPath && previousPath !== newPath) {
    // Best-effort cleanup of the previous avatar file owned by this user.
    await supabase.storage.from('avatars').remove([previousPath]);
  }

  revalidatePath('/', 'layout');
  revalidatePath('/perfil/editar');
  if (currentProfile?.username) {
    revalidatePath(`/u/${currentProfile.username}`);
  }

  return { ok: true, avatarUrl: publicUrl };
}

export async function removeAvatarAction(): Promise<AvatarActionResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: 'Serviço indisponível no momento. Tente novamente.' };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: 'Sua sessão expirou. Entre novamente para remover a foto.' };
  }

  const { data: currentProfile } = await supabase
    .from('profiles')
    .select('avatar_url, username')
    .eq('id', user.id)
    .maybeSingle();

  const previousPath = extractAvatarStoragePath(currentProfile?.avatar_url, user.id);

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ avatar_url: null })
    .eq('id', user.id);

  if (updateError) {
    return { ok: false, error: 'Não foi possível remover a foto agora. Tente novamente.' };
  }

  if (previousPath) {
    await supabase.storage.from('avatars').remove([previousPath]);
  }

  revalidatePath('/', 'layout');
  revalidatePath('/perfil/editar');
  if (currentProfile?.username) {
    revalidatePath(`/u/${currentProfile.username}`);
  }

  return { ok: true, avatarUrl: null };
}

export async function followUserAction(
  targetUserId: string,
  targetUsername: string,
): Promise<SimpleActionResult> {
  if (!UUID_REGEX.test(targetUserId)) {
    return { ok: false, error: 'Perfil inválido.' };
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
    return { ok: false, error: 'Entre na sua conta para seguir pessoas.' };
  }

  if (user.id === targetUserId) {
    return { ok: false, error: 'Você não pode seguir o próprio perfil.' };
  }

  const { error: insertError } = await supabase.from('follows').insert({
    follower_id: user.id,
    followee_id: targetUserId,
  });

  // Ignore duplicate primary key (23505) so repeated clicks stay idempotent.
  if (insertError && insertError.code !== '23505') {
    return { ok: false, error: 'Não foi possível seguir agora. Tente novamente.' };
  }

  const { data: viewerProfile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  revalidatePath(`/u/${targetUsername}`);
  revalidatePath(`/u/${targetUsername}/seguidores`);
  revalidatePath('/buscar');
  if (viewerProfile?.username) {
    revalidatePath(`/u/${viewerProfile.username}`);
    revalidatePath(`/u/${viewerProfile.username}/seguindo`);
  }

  return { ok: true };
}

export async function unfollowUserAction(
  targetUserId: string,
  targetUsername: string,
): Promise<SimpleActionResult> {
  if (!UUID_REGEX.test(targetUserId)) {
    return { ok: false, error: 'Perfil inválido.' };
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
    return { ok: false, error: 'Entre na sua conta para deixar de seguir.' };
  }

  const { error: deleteError } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', user.id)
    .eq('followee_id', targetUserId);

  if (deleteError) {
    return { ok: false, error: 'Não foi possível deixar de seguir agora. Tente novamente.' };
  }

  const { data: viewerProfile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  revalidatePath(`/u/${targetUsername}`);
  revalidatePath(`/u/${targetUsername}/seguidores`);
  revalidatePath('/buscar');
  if (viewerProfile?.username) {
    revalidatePath(`/u/${viewerProfile.username}`);
    revalidatePath(`/u/${viewerProfile.username}/seguindo`);
  }

  return { ok: true };
}

export async function updateProfileVisibilityAction(
  isPublic: boolean,
): Promise<ProfileVisibilityActionResult> {
  if (typeof isPublic !== 'boolean') {
    return { ok: false, error: 'Valor inválido para visibilidade do perfil.' };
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
    return { ok: false, error: 'Sua sessão expirou. Entre novamente para alterar a privacidade.' };
  }

  const { data: updated, error: updateError } = await supabase
    .from('profiles')
    .update({ is_public: isPublic })
    .eq('id', user.id)
    .select('username, is_public')
    .maybeSingle();

  if (updateError || !updated) {
    return { ok: false, error: 'Não foi possível salvar a visibilidade agora. Tente novamente.' };
  }

  revalidatePath('/perfil/editar');
  revalidatePath('/sitemap.xml');
  if (updated.username) {
    revalidatePath(`/u/${updated.username}`);
    revalidatePath(`/u/${updated.username}/seguidores`);
    revalidatePath(`/u/${updated.username}/seguindo`);
  }

  return { ok: true, isPublic: updated.is_public };
}

export async function updateTopAlbumsModeAction(
  mode: TopAlbumsMode,
): Promise<TopAlbumsModeActionResult> {
  const validation = validateTopAlbumsMode(mode);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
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
    return { ok: false, error: 'Sua sessão expirou. Entre novamente para atualizar seu Top 4.' };
  }

  const { data: updated, error: updateError } = await supabase
    .from('profiles')
    .update({ top_albums_mode: validation.value })
    .eq('id', user.id)
    .select('username, top_albums_mode')
    .maybeSingle();

  if (updateError || !updated) {
    return {
      ok: false,
      error: 'Não foi possível salvar a preferência do Top 4 agora. Tente novamente.',
    };
  }

  revalidatePath('/perfil/editar');
  if (updated.username) {
    revalidatePath(`/u/${updated.username}`);
  }

  return { ok: true, mode: resolveTopAlbumsMode(updated.top_albums_mode) };
}
