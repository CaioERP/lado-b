import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { isUuid } from '@/lib/data/albums';
import { getViewerActiveRounds } from '@/lib/data/rounds';
import { isMissingRelationError } from '@/lib/domain/mentions';
import {
  buildNotificationTodoItems,
  extractMentionExcerpt,
  extractNotificationPayloadMeta,
  NOTIFICATIONS_PAGE_SIZE,
  TASK_NOTIFICATION_KINDS,
  TODO_TAG_WINDOW_DAYS,
  type EnrichedNotificationItem,
  type NotificationActorProfile,
  type NotificationAlbumSummary,
  type NotificationCursor,
  type NotificationTodoItem,
  type TaggedIndicationInput,
} from '@/lib/domain/notifications';
import { isValidNotificationKind, renderNotification } from '@/lib/domain/social';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import type { Database } from '@/lib/supabase/database.types';

export interface NotificationTodoData {
  items: NotificationTodoItem[];
  activeTodoTagAlbumIds: string[];
}

export interface NotificationsActivityPage {
  items: EnrichedNotificationItem[];
  hasMore: boolean;
  nextCursor: NotificationCursor | null;
}

async function batchFetchGroupCovers(
  supabase: SupabaseClient<Database>,
  groupIds: readonly string[],
): Promise<Map<string, string | null>> {
  const uniqueIds = Array.from(new Set(groupIds.filter((id) => isUuid(id))));
  const result = new Map<string, string | null>();
  if (uniqueIds.length === 0) {
    return result;
  }

  const [roundsRes, groupAlbumsRes] = await Promise.all([
    supabase
      .from('rounds')
      .select('group_id, number, album:albums!rounds_album_id_fkey(cover_url)')
      .in('group_id', uniqueIds)
      .not('album_id', 'is', null)
      .order('number', { ascending: false }),
    supabase
      .from('group_albums')
      .select('group_id, added_at, album:albums!group_albums_album_id_fkey(cover_url)')
      .in('group_id', uniqueIds)
      .order('added_at', { ascending: false }),
  ]);

  for (const row of roundsRes.data ?? []) {
    if (result.has(row.group_id)) {
      continue;
    }
    const url = row.album?.cover_url?.trim() || null;
    if (url) {
      result.set(row.group_id, url);
    }
  }

  for (const row of groupAlbumsRes.data ?? []) {
    if (result.has(row.group_id)) {
      continue;
    }
    const url = row.album?.cover_url?.trim() || null;
    if (url) {
      result.set(row.group_id, url);
    }
  }

  return result;
}

/**
 * Loads the live "Para fazer" tasks for `/notificacoes` (both main column and xl+ right rail).
 * Request-memoized via React `cache()` so `page.tsx` and `@rail/notificacoes/page.tsx` share one load.
 * Strictly goes through the viewer's RLS-enforced Supabase client.
 */
export const getNotificationTodoData = cache(
  async (
    supabase: SupabaseClient<Database>,
    viewerId: string,
    locale: Locale = DEFAULT_LOCALE,
  ): Promise<NotificationTodoData> => {
    const nowMs = Date.now();
    const cutoffIso = new Date(nowMs - TODO_TAG_WINDOW_DAYS * 86_400_000).toISOString();

    const [activeRounds, tagsRes] = await Promise.all([
      getViewerActiveRounds(supabase, viewerId),
      supabase
        .from('group_album_tags')
        .select(
          'group_id, album_id, tagged_by, created_at, tagger:profiles!group_album_tags_tagged_by_fkey(id, display_name)',
        )
        .eq('user_id', viewerId)
        .gte('created_at', cutoffIso)
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    const pickGroupIds = activeRounds
      .filter((round) => round.actionState === 'needs_pick')
      .map((round) => round.groupId);

    const tagRows =
      tagsRes.error && isMissingRelationError(tagsRes.error) ? [] : (tagsRes.data ?? []);

    const tagAlbumIds = Array.from(new Set(tagRows.map((row) => row.album_id)));
    const tagGroupIds = Array.from(new Set(tagRows.map((row) => row.group_id)));

    const [groupCoverById, albumsRes, groupsRes, reviewsRes, queueRes] = await Promise.all([
      batchFetchGroupCovers(supabase, pickGroupIds),
      tagAlbumIds.length > 0
        ? supabase.from('albums').select('id, title, artist, cover_url').in('id', tagAlbumIds)
        : Promise.resolve({ data: null }),
      tagGroupIds.length > 0
        ? supabase.from('groups').select('id, name').in('id', tagGroupIds)
        : Promise.resolve({ data: null }),
      tagAlbumIds.length > 0
        ? supabase
            .from('reviews')
            .select('album_id')
            .eq('user_id', viewerId)
            .in('album_id', tagAlbumIds)
        : Promise.resolve({ data: null }),
      tagAlbumIds.length > 0
        ? supabase
            .from('listen_queue')
            .select('album_id')
            .eq('user_id', viewerId)
            .in('album_id', tagAlbumIds)
        : Promise.resolve({ data: null }),
    ]);

    const albumById = new Map((albumsRes.data ?? []).map((album) => [album.id, album] as const));
    const groupById = new Map((groupsRes.data ?? []).map((group) => [group.id, group] as const));
    const ratedAlbumIds = new Set((reviewsRes.data ?? []).map((row) => row.album_id));
    const queuedAlbumIds = new Set((queueRes.data ?? []).map((row) => row.album_id));

    const taggedIndications: TaggedIndicationInput[] = [];
    for (const row of tagRows) {
      if (ratedAlbumIds.has(row.album_id) || queuedAlbumIds.has(row.album_id)) {
        continue;
      }
      const album = albumById.get(row.album_id);
      const group = groupById.get(row.group_id);
      const taggerName = row.tagger?.display_name?.trim();
      if (!album || !group || !taggerName) {
        continue;
      }
      taggedIndications.push({
        groupId: row.group_id,
        groupName: group.name,
        albumId: row.album_id,
        albumTitle: album.title,
        albumArtist: album.artist,
        albumCoverUrl: album.cover_url,
        taggedById: row.tagged_by,
        taggedByName: taggerName,
        createdAt: row.created_at,
      });
    }

    const items = buildNotificationTodoItems({
      activeRounds,
      taggedIndications,
      groupCoverById,
      nowMs,
      locale,
    });

    const activeTodoTagAlbumIds = items
      .filter((item): item is Extract<NotificationTodoItem, { kind: 'indication' }> => {
        return item.kind === 'indication';
      })
      .map((item) => item.albumId);

    return { items, activeTodoTagAlbumIds };
  },
);

/**
 * Checks whether the viewer has any unread task-kind notifications that should be marked read
 * when opening `/notificacoes`.
 */
export async function hasUnreadTaskNotifications(
  supabase: SupabaseClient<Database>,
  viewerId: string,
): Promise<boolean> {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', viewerId)
    .in('kind', [...TASK_NOTIFICATION_KINDS])
    .is('read_at', null);

  return !error && (count ?? 0) > 0;
}

/**
 * Loads a paginated page of Atividade notifications (excluding task kinds) with batch-fetched
 * actor profiles, overlapping reaction actors, album covers, follow-back status, and blind-safe
 * RLS-filtered review mention excerpts. Zero N+1 queries.
 */
export async function getNotificationsActivityPage(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  options?: {
    limit?: number;
    cursor?: NotificationCursor | null;
    locale?: Locale;
  },
): Promise<NotificationsActivityPage> {
  const boundedLimit = Math.min(
    100,
    Math.max(1, Math.trunc(options?.limit ?? NOTIFICATIONS_PAGE_SIZE)),
  );
  const locale = options?.locale ?? DEFAULT_LOCALE;
  const cursor = options?.cursor ?? null;

  let query = supabase
    .from('notifications')
    .select('id, kind, payload, read_at, created_at')
    .eq('user_id', viewerId)
    .not('kind', 'in', `(${TASK_NOTIFICATION_KINDS.join(',')})`)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(boundedLimit + 1);

  if (cursor) {
    query = query.or(
      `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`,
    );
  }

  const { data, error } = await query;
  if (error || !data || data.length === 0) {
    return { items: [], hasMore: false, nextCursor: null };
  }

  const hasMore = data.length > boundedLimit;
  const pageRows = hasMore ? data.slice(0, boundedLimit) : data;
  const lastRow = pageRows[pageRows.length - 1];
  const nextCursor: NotificationCursor | null =
    hasMore && lastRow ? { createdAt: lastRow.created_at, id: lastRow.id } : null;

  const parsedRows = pageRows
    .filter((row) => isValidNotificationKind(row.kind))
    .map((row) => ({
      row,
      kind: row.kind as Parameters<typeof renderNotification>[0],
      meta: extractNotificationPayloadMeta(row.payload),
    }));

  const actorIdSet = new Set<string>();
  const albumIdSet = new Set<string>();
  const mentionReviewIdSet = new Set<string>();
  const followerActorIdSet = new Set<string>();
  const aggregatedReactionReviewIdSet = new Set<string>();

  for (const { kind, meta } of parsedRows) {
    if (meta.actorId && isUuid(meta.actorId)) {
      actorIdSet.add(meta.actorId);
    }
    if (meta.albumId && isUuid(meta.albumId)) {
      albumIdSet.add(meta.albumId);
    }
    if (kind === 'review_mention' && meta.reviewId && isUuid(meta.reviewId)) {
      mentionReviewIdSet.add(meta.reviewId);
    }
    if (kind === 'new_follower' && meta.actorId && isUuid(meta.actorId)) {
      followerActorIdSet.add(meta.actorId);
    }
    if (
      kind === 'reaction' &&
      meta.otherActorsCount > 0 &&
      meta.reviewId &&
      isUuid(meta.reviewId)
    ) {
      aggregatedReactionReviewIdSet.add(meta.reviewId);
    }
  }

  const albumIds = Array.from(albumIdSet);
  const mentionReviewIds = Array.from(mentionReviewIdSet);
  const followerActorIds = Array.from(followerActorIdSet);
  const aggregatedReactionReviewIds = Array.from(aggregatedReactionReviewIdSet);

  // Batch 1: albums, RLS-guarded mention review bodies (never scores), viewer follows, reaction co-actors.
  const [albumsRes, mentionReviewsRes, followsRes, reactionsRes] = await Promise.all([
    albumIds.length > 0
      ? supabase.from('albums').select('id, title, artist, cover_url').in('id', albumIds)
      : Promise.resolve({ data: null }),
    mentionReviewIds.length > 0
      ? supabase.from('reviews').select('id, body').in('id', mentionReviewIds)
      : Promise.resolve({ data: null }),
    followerActorIds.length > 0
      ? supabase
          .from('follows')
          .select('followee_id')
          .eq('follower_id', viewerId)
          .in('followee_id', followerActorIds)
      : Promise.resolve({ data: null }),
    aggregatedReactionReviewIds.length > 0
      ? supabase
          .from('reactions')
          .select('review_id, group_id, user_id, created_at')
          .in('review_id', aggregatedReactionReviewIds)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: null }),
  ]);

  // Map up to 2 recent distinct reactor IDs per (review_id, group_id) so we can pick a secondary avatar.
  const reactorIdsByKey = new Map<string, string[]>();
  for (const rx of reactionsRes.data ?? []) {
    if (rx.user_id === viewerId) {
      continue;
    }
    const key = `${rx.review_id}:${rx.group_id}`;
    const list = reactorIdsByKey.get(key) ?? [];
    if (!list.includes(rx.user_id) && list.length < 3) {
      list.push(rx.user_id);
      reactorIdsByKey.set(key, list);
      actorIdSet.add(rx.user_id);
    }
  }

  // Batch 2: all actor profiles (including secondary reactors) in a single query.
  const allActorIds = Array.from(actorIdSet);
  const profilesRes =
    allActorIds.length > 0
      ? await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, avatar_color')
          .in('id', allActorIds)
      : { data: null };

  const profileById = new Map<string, NotificationActorProfile>();
  for (const profile of profilesRes.data ?? []) {
    profileById.set(profile.id, {
      id: profile.id,
      username: profile.username,
      displayName: profile.display_name,
      avatarUrl: profile.avatar_url,
      avatarColor: profile.avatar_color,
    });
  }

  const albumById = new Map<string, NotificationAlbumSummary>();
  for (const album of albumsRes.data ?? []) {
    albumById.set(album.id, {
      id: album.id,
      title: album.title,
      artist: album.artist,
      coverUrl: album.cover_url,
    });
  }

  const mentionBodyByReviewId = new Map<string, string | null>();
  for (const review of mentionReviewsRes.data ?? []) {
    mentionBodyByReviewId.set(review.id, review.body);
  }

  const followingSet = new Set((followsRes.data ?? []).map((row) => row.followee_id));

  const items: EnrichedNotificationItem[] = parsedRows.map(({ row, kind, meta }) => {
    const rendered = renderNotification(kind, row.payload, locale);
    const actor = meta.actorId ? (profileById.get(meta.actorId) ?? null) : null;
    const album = meta.albumId ? (albumById.get(meta.albumId) ?? null) : null;

    const secondaryActors: NotificationActorProfile[] = [];
    if (kind === 'reaction' && meta.otherActorsCount > 0 && meta.reviewId && meta.groupId) {
      const candidates = reactorIdsByKey.get(`${meta.reviewId}:${meta.groupId}`) ?? [];
      for (const candidateId of candidates) {
        if (candidateId === meta.actorId) {
          continue;
        }
        const profile = profileById.get(candidateId);
        if (profile) {
          secondaryActors.push(profile);
          break;
        }
      }
    }

    const mentionExcerpt =
      kind === 'review_mention' && meta.reviewId && mentionBodyByReviewId.has(meta.reviewId)
        ? extractMentionExcerpt(mentionBodyByReviewId.get(meta.reviewId), viewerId, 80)
        : null;

    const viewerFollowsActor =
      kind === 'new_follower' && meta.actorId ? followingSet.has(meta.actorId) : false;

    return {
      id: row.id,
      kind,
      text: rendered.text,
      href: rendered.href,
      iconKind: rendered.iconKind,
      readAt: row.read_at,
      createdAt: row.created_at,
      meta,
      actor,
      secondaryActors,
      album,
      mentionExcerpt,
      viewerFollowsActor,
    };
  });

  return { items, hasMore, nextCursor };
}
