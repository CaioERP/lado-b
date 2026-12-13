'use server';

import { revalidatePath } from 'next/cache';
import { isUuid } from '@/lib/data/albums';
import {
  isValidReactionKind,
  validateCommentBody,
  type ReactionKind,
  type ReviewCommentItem,
} from '@/lib/domain/social';
import { createClient } from '@/lib/supabase/server';

export type SocialActionResult<T = undefined> =
  | (T extends undefined ? { ok: true; notice?: string } : { ok: true; data: T; notice?: string })
  | { ok: false; error: string };

interface RevalidationContext {
  groupId: string;
  albumId?: string;
  roundNumber?: number;
}

async function getAuthenticatedClient() {
  const supabase = await createClient();
  if (!supabase) {
    return {
      ok: false as const,
      error: 'Serviço indisponível no momento. Tente novamente.',
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false as const,
      error: 'Sua sessão expirou. Entre novamente para continuar.',
    };
  }

  return { ok: true as const, supabase, user };
}

function revalidateSocialPaths(ctx: RevalidationContext): void {
  revalidatePath(`/grupos/${ctx.groupId}`);
  if (ctx.roundNumber !== undefined) {
    revalidatePath(`/grupos/${ctx.groupId}/rodadas/${ctx.roundNumber}`);
  }
  if (ctx.albumId) {
    revalidatePath(`/album/${ctx.albumId}`);
  }
  revalidatePath('/notificacoes');
}

export async function toggleReactionAction(input: {
  groupId: string;
  reviewId: string;
  kind: ReactionKind;
  albumId?: string;
  roundNumber?: number;
}): Promise<SocialActionResult<{ reacted: boolean }>> {
  if (!isUuid(input.groupId) || !isUuid(input.reviewId)) {
    return { ok: false, error: 'Avaliação ou grupo inválido.' };
  }

  if (!isValidReactionKind(input.kind)) {
    return { ok: false, error: 'Reação inválida.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { data: existing, error: selectError } = await auth.supabase
    .from('reactions')
    .select('kind')
    .eq('review_id', input.reviewId)
    .eq('group_id', input.groupId)
    .eq('user_id', auth.user.id)
    .eq('kind', input.kind)
    .maybeSingle();

  if (selectError) {
    return { ok: false, error: 'Não foi possível atualizar sua reação agora. Tente novamente.' };
  }

  if (existing) {
    const { error: deleteError } = await auth.supabase
      .from('reactions')
      .delete()
      .eq('review_id', input.reviewId)
      .eq('group_id', input.groupId)
      .eq('user_id', auth.user.id)
      .eq('kind', input.kind);

    if (deleteError) {
      return { ok: false, error: 'Não foi possível remover sua reação agora. Tente novamente.' };
    }

    revalidateSocialPaths(input);
    return { ok: true, data: { reacted: false } };
  }

  const { error: insertError } = await auth.supabase.from('reactions').insert({
    review_id: input.reviewId,
    group_id: input.groupId,
    user_id: auth.user.id,
    kind: input.kind,
  });

  if (insertError) {
    if (insertError.code === '23505') {
      revalidateSocialPaths(input);
      return { ok: true, data: { reacted: true } };
    }
    if (insertError.code === '42501') {
      return {
        ok: false,
        error: 'Você não pode reagir a esta avaliação neste grupo.',
      };
    }
    return { ok: false, error: 'Não foi possível salvar sua reação agora. Tente novamente.' };
  }

  revalidateSocialPaths(input);
  return { ok: true, data: { reacted: true } };
}

export async function createCommentAction(input: {
  groupId: string;
  reviewId: string;
  body: string;
  albumId?: string;
  roundNumber?: number;
}): Promise<SocialActionResult<{ comment: ReviewCommentItem }>> {
  if (!isUuid(input.groupId) || !isUuid(input.reviewId)) {
    return { ok: false, error: 'Avaliação ou grupo inválido.' };
  }

  const validation = validateCommentBody(input.body);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { data, error } = await auth.supabase
    .from('comments')
    .insert({
      group_id: input.groupId,
      review_id: input.reviewId,
      user_id: auth.user.id,
      body: validation.value,
    })
    .select(
      'id, body, created_at, edited_at, author:profiles!comments_user_id_fkey(id, username, display_name, avatar_url, avatar_color)',
    )
    .single();

  if (error || !data || !data.author || !data.author.username) {
    if (error?.code === '42501') {
      return { ok: false, error: 'Você não pode comentar nesta avaliação neste grupo.' };
    }
    if (error?.code === '23514') {
      return { ok: false, error: 'O comentário precisa ter entre 1 e 1000 caracteres.' };
    }
    return { ok: false, error: 'Não foi possível publicar seu comentário agora. Tente novamente.' };
  }

  revalidateSocialPaths(input);

  return {
    ok: true,
    notice: 'Comentário publicado',
    data: {
      comment: {
        id: data.id,
        body: data.body,
        createdAt: data.created_at,
        editedAt: data.edited_at,
        author: {
          id: data.author.id,
          username: data.author.username,
          displayName: data.author.display_name,
          avatarUrl: data.author.avatar_url,
          avatarColor: data.author.avatar_color,
        },
      },
    },
  };
}

export async function editCommentAction(input: {
  commentId: string;
  groupId: string;
  body: string;
  albumId?: string;
  roundNumber?: number;
}): Promise<SocialActionResult<{ body: string; editedAt: string | null }>> {
  if (!isUuid(input.commentId) || !isUuid(input.groupId)) {
    return { ok: false, error: 'Comentário inválido.' };
  }

  const validation = validateCommentBody(input.body);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { data, error } = await auth.supabase
    .from('comments')
    .update({ body: validation.value })
    .eq('id', input.commentId)
    .eq('group_id', input.groupId)
    .eq('user_id', auth.user.id)
    .select('id, body, edited_at')
    .maybeSingle();

  if (error) {
    return { ok: false, error: 'Não foi possível salvar a edição agora. Tente novamente.' };
  }

  if (!data) {
    return { ok: false, error: 'Você só pode editar seus próprios comentários.' };
  }

  revalidateSocialPaths(input);

  return {
    ok: true,
    notice: 'Comentário atualizado',
    data: {
      body: data.body,
      editedAt: data.edited_at,
    },
  };
}

export async function deleteCommentAction(input: {
  commentId: string;
  groupId: string;
  albumId?: string;
  roundNumber?: number;
}): Promise<SocialActionResult> {
  if (!isUuid(input.commentId) || !isUuid(input.groupId)) {
    return { ok: false, error: 'Comentário inválido.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { data, error } = await auth.supabase
    .from('comments')
    .delete()
    .eq('id', input.commentId)
    .eq('group_id', input.groupId)
    .select('id')
    .maybeSingle();

  if (error) {
    return { ok: false, error: 'Não foi possível excluir o comentário agora. Tente novamente.' };
  }

  if (!data) {
    return { ok: false, error: 'Você não tem permissão para excluir este comentário.' };
  }

  revalidateSocialPaths(input);
  return { ok: true, notice: 'Comentário excluído' };
}

export async function markNotificationReadAction(
  notificationId: string,
): Promise<SocialActionResult> {
  if (!isUuid(notificationId)) {
    return { ok: false, error: 'Notificação inválida.' };
  }

  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .eq('user_id', auth.user.id)
    .is('read_at', null);

  if (error) {
    return { ok: false, error: 'Não foi possível marcar a notificação como lida.' };
  }

  revalidatePath('/', 'layout');
  revalidatePath('/notificacoes');
  return { ok: true };
}

export async function markAllNotificationsReadAction(): Promise<SocialActionResult> {
  const auth = await getAuthenticatedClient();
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', auth.user.id)
    .is('read_at', null);

  if (error) {
    return { ok: false, error: 'Não foi possível marcar as notificações como lidas agora.' };
  }

  revalidatePath('/', 'layout');
  revalidatePath('/notificacoes');
  return { ok: true, notice: 'Todas as notificações foram marcadas como lidas' };
}
