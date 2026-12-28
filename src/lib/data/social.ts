import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { isUuid } from '@/lib/data/albums';
import {
  emptyReactionSummaries,
  isValidNotificationKind,
  isValidReactionKind,
  renderNotification,
  type NotificationListItem,
  type PolemicaData,
  type ReactionPerson,
  type ReviewCommentItem,
  type ReviewReactionSummary,
  type ReviewSocialData,
} from '@/lib/domain/social';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import type { Database } from '@/lib/supabase/database.types';

export type {
  NotificationListItem,
  PolemicaData,
  ReactionPerson,
  ReviewCommentItem,
  ReviewReactionSummary,
  ReviewSocialData,
};

function buildEmptySocial(viewer?: ReactionPerson): ReviewSocialData {
  return {
    reactions: emptyReactionSummaries(),
    comments: [],
    ...(viewer ? { viewer } : {}),
  };
}

/**
 * Loads reactions and comments for a batch of reviews inside a SINGLE group.
 * Goes through normal RLS so non-members and blind-hidden reviews return nothing.
 */
export async function getGroupReviewsSocial(
  supabase: SupabaseClient<Database>,
  groupId: string,
  reviewIds: readonly string[],
  viewerId: string,
): Promise<Record<string, ReviewSocialData>> {
  const uniqueIds = Array.from(new Set(reviewIds.filter((id) => isUuid(id))));
  const result: Record<string, ReviewSocialData> = {};

  if (!isUuid(groupId) || uniqueIds.length === 0) {
    for (const reviewId of uniqueIds) {
      result[reviewId] = buildEmptySocial();
    }
    return result;
  }

  const [reactionsRes, commentsRes, viewerRes] = await Promise.all([
    supabase
      .from('reactions')
      .select(
        'review_id, user_id, kind, created_at, profile:profiles!reactions_user_id_fkey(id, username, display_name, avatar_url, avatar_color)',
      )
      .eq('group_id', groupId)
      .in('review_id', uniqueIds)
      .order('created_at', { ascending: true })
      .order('user_id', { ascending: true }),
    supabase
      .from('comments')
      .select(
        'id, review_id, body, created_at, edited_at, author:profiles!comments_user_id_fkey(id, username, display_name, avatar_url, avatar_color)',
      )
      .eq('group_id', groupId)
      .in('review_id', uniqueIds)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true }),
    isUuid(viewerId)
      ? supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, avatar_color')
          .eq('id', viewerId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const viewerProfile: ReactionPerson | undefined =
    viewerRes.data && viewerRes.data.username
      ? {
          id: viewerRes.data.id,
          username: viewerRes.data.username,
          displayName: viewerRes.data.display_name,
          avatarUrl: viewerRes.data.avatar_url,
          avatarColor: viewerRes.data.avatar_color,
        }
      : undefined;

  for (const reviewId of uniqueIds) {
    result[reviewId] = buildEmptySocial(viewerProfile);
  }

  for (const row of reactionsRes.data ?? []) {
    if (!isValidReactionKind(row.kind)) {
      continue;
    }
    const entry = result[row.review_id];
    if (!entry) {
      continue;
    }
    const bucket = entry.reactions.find((item) => item.kind === row.kind);
    if (!bucket) {
      continue;
    }
    bucket.count += 1;
    if (row.user_id === viewerId) {
      bucket.reactedByViewer = true;
    }
    if (row.profile && row.profile.username) {
      bucket.people.push({
        id: row.profile.id,
        username: row.profile.username,
        displayName: row.profile.display_name,
        avatarUrl: row.profile.avatar_url,
        avatarColor: row.profile.avatar_color,
      });
    }
  }

  for (const row of commentsRes.data ?? []) {
    const entry = result[row.review_id];
    if (!entry || !row.author || !row.author.username) {
      continue;
    }
    entry.comments.push({
      id: row.id,
      body: row.body,
      createdAt: row.created_at,
      editedAt: row.edited_at,
      author: {
        id: row.author.id,
        username: row.author.username,
        displayName: row.author.display_name,
        avatarUrl: row.author.avatar_url,
        avatarColor: row.author.avatar_color,
      },
    });
  }

  return result;
}

/**
 * Counts unread notifications for the signed-in user on the server per request.
 */
export async function getUnreadNotificationCount(
  supabase: SupabaseClient<Database>,
  viewerId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', viewerId)
    .is('read_at', null);

  if (error || count === null) {
    return 0;
  }

  return count;
}

/**
 * Loads the signed-in user's notifications ordered newest first.
 */
export async function getNotificationsList(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  limit = 60,
  locale: Locale = DEFAULT_LOCALE,
): Promise<NotificationListItem[]> {
  const boundedLimit = Math.min(100, Math.max(1, Math.trunc(limit)));
  const { data, error } = await supabase
    .from('notifications')
    .select('id, kind, payload, read_at, created_at')
    .eq('user_id', viewerId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(boundedLimit);

  if (error || !data) {
    return [];
  }

  const items: NotificationListItem[] = [];
  for (const row of data) {
    if (!isValidNotificationKind(row.kind)) {
      continue;
    }
    const rendered = renderNotification(row.kind, row.payload, locale);
    items.push({
      id: row.id,
      kind: row.kind,
      text: rendered.text,
      href: rendered.href,
      iconKind: rendered.iconKind,
      readAt: row.read_at,
      createdAt: row.created_at,
    });
  }

  return items;
}

function mapPolemicaRow(
  row: Database['public']['Functions']['group_polemica']['Returns'][number] | null | undefined,
): PolemicaData | null {
  if (!row) {
    return null;
  }

  return {
    albumId: row.album_id,
    albumTitle: row.album_title,
    albumArtist: row.album_artist,
    albumYear: row.album_year,
    albumCoverUrl: row.album_cover_url,
    ratingCount: row.rating_count,
    stdDev: Number(row.stddev),
    meanScore: Number(row.mean_score),
    minScore: Number(row.min_score),
    maxScore: Number(row.max_score),
    spread: Number(row.spread),
    minRater: {
      userId: row.min_user_id,
      username: row.min_username,
      displayName: row.min_display_name,
    },
    maxRater: {
      userId: row.max_user_id,
      username: row.max_username,
      displayName: row.max_display_name,
    },
  };
}

export async function getGroupPolemica(
  supabase: SupabaseClient<Database>,
  groupId: string,
): Promise<PolemicaData | null> {
  if (!isUuid(groupId)) {
    return null;
  }

  const { data, error } = await supabase.rpc('group_polemica', {
    target_group_id: groupId,
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    return null;
  }

  return mapPolemicaRow(data[0]);
}

export async function getRoundPolemica(
  supabase: SupabaseClient<Database>,
  roundId: string,
): Promise<PolemicaData | null> {
  if (!isUuid(roundId)) {
    return null;
  }

  const { data, error } = await supabase.rpc('round_polemica', {
    target_round_id: roundId,
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    return null;
  }

  return mapPolemicaRow(data[0]);
}
