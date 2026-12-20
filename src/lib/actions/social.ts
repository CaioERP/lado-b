'use server';

import { revalidatePath } from 'next/cache';
import { isUuid } from '@/lib/data/albums';
import {
  getNotificationsActivityPage,
  type NotificationsActivityPage,
} from '@/lib/data/notifications';
import { NOTIFICATIONS_PAGE_SIZE, type NotificationCursor } from '@/lib/domain/notifications';
import {
  isValidNotificationKind,
  isValidReactionKind,
  validateCommentBody,
  type NotificationKind,
  type ReactionKind,
  type ReviewCommentItem,
} from '@/lib/domain/social';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

export type SocialActionResult<T = undefined> =
  | (T extends undefined ? { ok: true; notice?: string } : { ok: true; data: T; notice?: string })
  | { ok: false; error: string };

interface RevalidationContext {
  groupId: string;
  albumId?: string;
  roundNumber?: number;
}

async function getAuthenticatedClient(locale: Locale) {
  const tCommon = getTranslator(locale, 'common');
  const tSocial = getTranslator(locale, 'social');

  const supabase = await createClient();
  if (!supabase) {
    return {
      ok: false as const,
      error: tCommon('serviceUnavailable'),
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false as const,
      error: tSocial('errSessionExpired'),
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
  const locale = await getLocale();
  const t = getTranslator(locale, 'social');

  if (!isUuid(input.groupId) || !isUuid(input.reviewId)) {
    return { ok: false, error: t('errInvalidReviewOrGroup') };
  }

  if (!isValidReactionKind(input.kind)) {
    return { ok: false, error: t('errInvalidReaction') };
  }

  const auth = await getAuthenticatedClient(locale);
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
    return { ok: false, error: t('errReactionUpdateFailed') };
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
      return { ok: false, error: t('errReactionRemoveFailed') };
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
        error: t('errReactionUnauthorized'),
      };
    }
    return { ok: false, error: t('errReactionSaveFailed') };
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
  const locale = await getLocale();
  const t = getTranslator(locale, 'social');

  if (!isUuid(input.groupId) || !isUuid(input.reviewId)) {
    return { ok: false, error: t('errInvalidReviewOrGroup') };
  }

  const validation = validateCommentBody(input.body, locale);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const auth = await getAuthenticatedClient(locale);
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
      return { ok: false, error: t('errCommentUnauthorized') };
    }
    if (error?.code === '23514') {
      return { ok: false, error: t('errCommentRange') };
    }
    return { ok: false, error: t('errCommentPublishFailed') };
  }

  revalidateSocialPaths(input);

  return {
    ok: true,
    notice: t('commentPublishedNotice'),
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
  const locale = await getLocale();
  const t = getTranslator(locale, 'social');

  if (!isUuid(input.commentId) || !isUuid(input.groupId)) {
    return { ok: false, error: t('errInvalidComment') };
  }

  const validation = validateCommentBody(input.body, locale);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const auth = await getAuthenticatedClient(locale);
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
    return { ok: false, error: t('errCommentEditFailed') };
  }

  if (!data) {
    return { ok: false, error: t('errCommentEditOwnOnly') };
  }

  revalidateSocialPaths(input);

  return {
    ok: true,
    notice: t('commentUpdatedNotice'),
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
  const locale = await getLocale();
  const t = getTranslator(locale, 'social');

  if (!isUuid(input.commentId) || !isUuid(input.groupId)) {
    return { ok: false, error: t('errInvalidComment') };
  }

  const auth = await getAuthenticatedClient(locale);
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
    return { ok: false, error: t('errCommentDeleteFailed') };
  }

  if (!data) {
    return { ok: false, error: t('errCommentDeleteUnauthorized') };
  }

  revalidateSocialPaths(input);
  return { ok: true, notice: t('commentDeletedNotice') };
}

export async function markNotificationReadAction(
  notificationId: string,
): Promise<SocialActionResult> {
  return markNotificationsReadAction([notificationId]);
}

export async function markNotificationsReadAction(
  notificationIds: readonly string[],
): Promise<SocialActionResult> {
  const locale = await getLocale();
  const tNotif = getTranslator(locale, 'notifications');

  const validIds = Array.from(new Set(notificationIds.filter((id) => isUuid(id)))).slice(0, 100);
  if (validIds.length === 0) {
    return { ok: false, error: tNotif('errInvalidNotification') };
  }

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return auth;
  }

  const { error } = await auth.supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', validIds)
    .eq('user_id', auth.user.id)
    .is('read_at', null);

  if (error) {
    return { ok: false, error: tNotif('errMarkReadFailed') };
  }

  revalidatePath('/', 'layout');
  revalidatePath('/notificacoes');
  return { ok: true };
}

export async function markAllNotificationsReadAction(options?: {
  kinds?: readonly NotificationKind[];
}): Promise<SocialActionResult> {
  const locale = await getLocale();
  const tNotif = getTranslator(locale, 'notifications');

  const requestedKinds = options?.kinds;
  let validKinds: NotificationKind[] | null = null;
  if (requestedKinds !== undefined) {
    const filtered = Array.from(
      new Set(
        requestedKinds.filter((kind): kind is NotificationKind => isValidNotificationKind(kind)),
      ),
    );
    if (filtered.length === 0) {
      return { ok: false, error: tNotif('errInvalidNotification') };
    }
    validKinds = filtered;
  }

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return auth;
  }

  let query = auth.supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', auth.user.id)
    .is('read_at', null);

  if (validKinds) {
    query = query.in('kind', validKinds);
  }

  const { error } = await query;

  if (error) {
    return { ok: false, error: tNotif('errMarkAllReadFailed') };
  }

  revalidatePath('/', 'layout');
  revalidatePath('/notificacoes');
  return { ok: true, notice: tNotif('allMarkedReadNotice') };
}

export async function loadMoreNotificationsAction(
  cursor: NotificationCursor,
): Promise<SocialActionResult<NotificationsActivityPage>> {
  const locale = await getLocale();
  const tNotif = getTranslator(locale, 'notifications');

  if (!cursor || !isUuid(cursor.id)) {
    return { ok: false, error: tNotif('errLoadMoreFailed') };
  }

  // Keep the timestamp exactly as the database returned it: Postgres stores microseconds, and
  // rounding to milliseconds would skip rows created in the same millisecond as the cursor row.
  const createdAt = typeof cursor.createdAt === 'string' ? cursor.createdAt.trim() : '';
  if (
    !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}(?::?\d{2})?)$/.test(
      createdAt,
    ) ||
    !Number.isFinite(Date.parse(createdAt))
  ) {
    return { ok: false, error: tNotif('errLoadMoreFailed') };
  }

  const auth = await getAuthenticatedClient(locale);
  if (!auth.ok) {
    return auth;
  }

  const page = await getNotificationsActivityPage(auth.supabase, auth.user.id, {
    limit: NOTIFICATIONS_PAGE_SIZE,
    cursor: {
      createdAt,
      id: cursor.id,
    },
    locale,
  });

  return { ok: true, data: page };
}
