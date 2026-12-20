import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { isUuid } from '@/lib/data/albums';
import { resolveAlbumYear } from '@/lib/domain/album';
import {
  isInviteActive,
  parseGroupRole,
  type GroupRole,
  type InviteInvalidReason,
} from '@/lib/domain/group';
import {
  computeGroupScore,
  MIN_GROUP_SCORE_MEMBERS,
  toGroupScoreSummary,
  type GroupScoreReviewInput,
  type GroupScoreSummary,
} from '@/lib/domain/group-score';
import type { GroupListExtraContextInput } from '@/lib/domain/groups-list';
import { isMissingRelationError } from '@/lib/domain/mentions';
import type { ReviewQuickTag } from '@/lib/domain/review';
import { deriveRoundState, isPickerDeadlineExpired } from '@/lib/domain/round';
import type { Database } from '@/lib/supabase/database.types';

export interface GroupRow {
  id: string;
  name: string;
  owner_id: string;
  rounds_enabled: boolean;
  round_duration_days: number;
  picker_timeout_hours: number;
  created_at: string;
}

/**
 * Request-memoized group row lookup shared between `generateMetadata` and page loaders.
 */
export const getGroupRow = cache(
  async (supabase: SupabaseClient<Database>, groupId: string): Promise<GroupRow | null> => {
    if (!isUuid(groupId)) {
      return null;
    }

    const { data, error } = await supabase
      .from('groups')
      .select(
        'id, name, owner_id, rounds_enabled, round_duration_days, picker_timeout_hours, created_at',
      )
      .eq('id', groupId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return data;
  },
);

export interface GroupMemberAvatar {
  id: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
}

export interface ViewerGroupListItem {
  id: string;
  name: string;
  viewerRole: GroupRole;
  memberCount: number;
  albumCount: number;
  memberIds: string[];
  memberAvatars: GroupMemberAvatar[];
  createdAt: string;
}

export interface GroupMemberItem {
  userId: string;
  role: GroupRole;
  joinedAt: string;
  rotationOrder: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
}

export interface GroupAlbumItem {
  groupId: string;
  albumId: string;
  deezerId: number;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  addedBy: string | null;
  addedByUsername: string | null;
  addedByDisplayName: string | null;
  addedAt: string;
  note: string | null;
  memberCount: number;
  ratedCount: number;
  averageScore: number | null;
  viewerScore: number | null;
  /** Joint group score computed strictly from RLS-visible reviews when every current member has rated. */
  groupScore: GroupScoreSummary | null;
  /** Group members tagged on this indication ("Quem vai gostar?"). */
  taggedMembers: GroupMemberAvatar[];
}

export interface GroupActivityItem {
  id: string;
  score: number;
  body: string | null;
  favoriteTrackTitle: string | null;
  tags: ReviewQuickTag[];
  createdAt: string;
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    avatarColor: string;
  };
  album: {
    id: string;
    title: string;
    artist: string;
    year: number | null;
    coverUrl: string | null;
  };
}

export interface GroupDetailData {
  group: {
    id: string;
    name: string;
    ownerId: string;
    roundsEnabled: boolean;
    roundDurationDays: number;
    pickerTimeoutHours: number;
    createdAt: string;
  };
  viewerRole: GroupRole;
  members: GroupMemberItem[];
  /** Authoritative list of all current group_members user IDs (including any pending onboarding). */
  allMemberIds: string[];
  albums: GroupAlbumItem[];
  activity: GroupActivityItem[];
}

export interface GroupInviteItem {
  id: string;
  groupId: string;
  token: string;
  createdAt: string;
  expiresAt: string;
  maxUses: number;
  uses: number;
  revokedAt: string | null;
  createdByDisplayName: string | null;
}

export interface GroupSettingsRotationMember {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  rotationOrder: number;
}

export interface GroupSettingsData {
  group: {
    id: string;
    name: string;
    ownerId: string;
    roundsEnabled: boolean;
    roundDurationDays: number;
    pickerTimeoutHours: number;
  };
  viewerRole: GroupRole;
  activeInvites: GroupInviteItem[];
  rotationMembers: GroupSettingsRotationMember[];
  hasOpenRound: boolean;
  currentRoundNumber: number | null;
}

export interface ViewerGroupAlbumOption {
  id: string;
  name: string;
  viewerRole: GroupRole;
  memberCount: number;
  memberIds: string[];
  /** Other members of the group (excluding viewer) available for "Quem vai gostar?". */
  members: GroupMemberAvatar[];
  hasAlbum: boolean;
}

export interface InvitePreviewData {
  groupName: string | null;
  memberCount: number | null;
  inviterDisplayName: string | null;
  inviterAvatarUrl: string | null;
  inviterAvatarColor: string | null;
  isValid: boolean;
  invalidReason: InviteInvalidReason | null;
  alreadyMember: boolean;
}

export interface GroupSearchContext {
  id: string;
  name: string;
  existingDeezerIds: Set<number>;
  members: GroupMemberAvatar[];
}

const ROLE_SORT_WEIGHT: Record<GroupRole, number> = {
  owner: 0,
  admin: 1,
  member: 2,
};

/**
 * Loads all groups the viewer belongs to, including member avatar stack and album count,
 * in a single query.
 */
export async function getViewerGroups(
  supabase: SupabaseClient<Database>,
  viewerId: string,
): Promise<ViewerGroupListItem[]> {
  const { data, error } = await supabase
    .from('groups')
    .select(
      'id, name, created_at, group_members(user_id, role, joined_at, profile:profiles!group_members_user_id_fkey(id, username, display_name, avatar_url, avatar_color)), group_albums(album_id)',
    )
    .order('created_at', { ascending: false });

  if (error || !data) {
    return [];
  }

  const items: ViewerGroupListItem[] = [];

  for (const row of data) {
    const members = [...(row.group_members ?? [])].sort((a, b) => {
      const roleDiff =
        ROLE_SORT_WEIGHT[parseGroupRole(a.role)] - ROLE_SORT_WEIGHT[parseGroupRole(b.role)];
      if (roleDiff !== 0) {
        return roleDiff;
      }
      return a.joined_at.localeCompare(b.joined_at);
    });

    const viewerRow = members.find((m) => m.user_id === viewerId);
    if (!viewerRow) {
      continue;
    }

    const memberAvatars: GroupMemberAvatar[] = [];
    for (const member of members) {
      if (!member.profile) {
        continue;
      }
      memberAvatars.push({
        id: member.profile.id,
        username: member.profile.username,
        displayName: member.profile.display_name,
        avatarUrl: member.profile.avatar_url,
        avatarColor: member.profile.avatar_color,
      });
    }

    items.push({
      id: row.id,
      name: row.name,
      viewerRole: parseGroupRole(viewerRow.role),
      memberCount: members.length,
      albumCount: (row.group_albums ?? []).length,
      memberIds: members.map((m) => m.user_id),
      memberAvatars,
      createdAt: row.created_at,
    });
  }

  return items;
}

/**
 * Loads lightweight per-group context for the `/grupos` cards (up to 10 groups):
 * - active `awaiting_pick` round waiting on another member,
 * - latest revealed (`closed`) round cover and joint group score (RLS-filtered, never blind),
 * - latest 4 distinct `group_albums` cover URLs and most recent indication timestamp.
 */
export async function getViewerGroupsListContext(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  groups: readonly Pick<ViewerGroupListItem, 'id' | 'memberIds'>[],
  activeGroupIds: ReadonlySet<string>,
): Promise<Map<string, GroupListExtraContextInput>> {
  const result = new Map<string, GroupListExtraContextInput>();
  if (groups.length === 0) {
    return result;
  }

  const groupIds = groups.map((group) => group.id);
  const nowMs = Date.now();

  const [roundsRes, groupAlbumsRes] = await Promise.all([
    supabase
      .from('rounds')
      .select(
        'id, group_id, number, album_id, picker_id, picker_deadline, opens_at, closes_at, closed_early_by, created_at, album:albums!rounds_album_id_fkey(id, title, artist, cover_url), picker:profiles!rounds_picker_id_fkey(id, display_name)',
      )
      .in('group_id', groupIds)
      .order('number', { ascending: false }),
    supabase
      .from('group_albums')
      .select('group_id, added_at, album:albums!group_albums_album_id_fkey(cover_url)')
      .in('group_id', groupIds)
      .order('added_at', { ascending: false }),
  ]);

  type LastRevealedRaw = {
    roundId: string;
    roundNumber: number;
    albumId: string;
    albumTitle: string;
    albumArtist: string;
    coverUrl: string | null;
    activityAt: string;
  };

  const awaitingOtherPickByGroup = new Map<
    string,
    NonNullable<GroupListExtraContextInput['awaitingOtherPick']>
  >();
  const lastRevealedByGroup = new Map<string, LastRevealedRaw>();

  for (const row of roundsRes.data ?? []) {
    const state = deriveRoundState(
      {
        albumId: row.album_id,
        pickerDeadline: row.picker_deadline,
        opensAt: row.opens_at,
        closesAt: row.closes_at,
        closedEarlyBy: row.closed_early_by,
      },
      nowMs,
    );

    if (
      !awaitingOtherPickByGroup.has(row.group_id) &&
      state === 'awaiting_pick' &&
      row.picker_id !== viewerId &&
      !isPickerDeadlineExpired(row.picker_deadline, nowMs)
    ) {
      awaitingOtherPickByGroup.set(row.group_id, {
        roundId: row.id,
        roundNumber: row.number,
        pickerName: row.picker?.display_name ?? null,
        pickerDeadline: row.picker_deadline,
        createdAt: row.created_at,
      });
    }

    if (!lastRevealedByGroup.has(row.group_id) && state === 'closed' && row.album !== null) {
      lastRevealedByGroup.set(row.group_id, {
        roundId: row.id,
        roundNumber: row.number,
        albumId: row.album.id,
        albumTitle: row.album.title,
        albumArtist: row.album.artist,
        coverUrl: row.album.cover_url,
        activityAt: row.closes_at ?? row.created_at,
      });
    }
  }

  const mosaicCoversByGroup = new Map<string, string[]>();
  const latestIndicationAtByGroup = new Map<string, string>();

  for (const row of groupAlbumsRes.data ?? []) {
    if (!latestIndicationAtByGroup.has(row.group_id)) {
      latestIndicationAtByGroup.set(row.group_id, row.added_at);
    }

    const coverUrl = row.album?.cover_url?.trim();
    if (!coverUrl) {
      continue;
    }

    const list = mosaicCoversByGroup.get(row.group_id) ?? [];
    if (list.length < 4 && !list.includes(coverUrl)) {
      list.push(coverUrl);
      mosaicCoversByGroup.set(row.group_id, list);
    }
  }

  // Defense-in-depth: only query reviews for strictly closed (revealed) rounds on groups that
  // do not have an active round, using the viewer's RLS-enforced client (`review_visible_to`).
  const scoreAlbumIdSet = new Set<string>();
  const scoreMemberIdSet = new Set<string>();

  for (const group of groups) {
    if (activeGroupIds.has(group.id) || awaitingOtherPickByGroup.has(group.id)) {
      continue;
    }
    const revealed = lastRevealedByGroup.get(group.id);
    if (!revealed || group.memberIds.length < MIN_GROUP_SCORE_MEMBERS) {
      continue;
    }
    scoreAlbumIdSet.add(revealed.albumId);
    for (const memberId of group.memberIds) {
      scoreMemberIdSet.add(memberId);
    }
  }

  const reviewsByAlbumId = new Map<string, GroupScoreReviewInput[]>();
  if (scoreAlbumIdSet.size > 0 && scoreMemberIdSet.size > 0) {
    const { data: reviewRows } = await supabase
      .from('reviews')
      .select('album_id, user_id, score')
      .in('album_id', Array.from(scoreAlbumIdSet))
      .in('user_id', Array.from(scoreMemberIdSet));

    for (const rev of reviewRows ?? []) {
      const entry: GroupScoreReviewInput = {
        userId: rev.user_id,
        score: Number(rev.score),
      };
      const list = reviewsByAlbumId.get(rev.album_id);
      if (list) {
        list.push(entry);
      } else {
        reviewsByAlbumId.set(rev.album_id, [entry]);
      }
    }
  }

  for (const group of groups) {
    const awaitingOtherPick = awaitingOtherPickByGroup.get(group.id) ?? null;
    const revealed = lastRevealedByGroup.get(group.id) ?? null;
    const shouldComputeScore =
      revealed !== null &&
      !activeGroupIds.has(group.id) &&
      !awaitingOtherPick &&
      group.memberIds.length >= MIN_GROUP_SCORE_MEMBERS;

    const groupScoreFormatted = shouldComputeScore
      ? (toGroupScoreSummary(
          computeGroupScore(group.memberIds, reviewsByAlbumId.get(revealed.albumId) ?? []),
        )?.formatted ?? null)
      : null;

    result.set(group.id, {
      awaitingOtherPick,
      lastRevealedRound: revealed
        ? {
            roundId: revealed.roundId,
            roundNumber: revealed.roundNumber,
            albumTitle: revealed.albumTitle,
            albumArtist: revealed.albumArtist,
            coverUrl: revealed.coverUrl,
            groupScoreFormatted,
            activityAt: revealed.activityAt,
          }
        : null,
      mosaicCoverUrls: mosaicCoversByGroup.get(group.id) ?? [],
      latestIndicationAt: latestIndicationAtByGroup.get(group.id) ?? null,
    });
  }

  return result;
}

/**
 * Loads recent visible reviews by group members on albums in the group.
 * Goes through normal reviews RLS so review_visible_to() stays in force.
 */
export async function getGroupActivity(
  supabase: SupabaseClient<Database>,
  albumIds: readonly string[],
  memberIds: readonly string[],
): Promise<GroupActivityItem[]> {
  if (albumIds.length === 0 || memberIds.length === 0) {
    return [];
  }

  const { data: reviewRows } = await supabase
    .from('reviews')
    .select(
      'id, score, body, created_at, author:profiles!reviews_user_id_fkey(id, username, display_name, avatar_url, avatar_color), album:albums!reviews_album_id_fkey(id, title, artist, year, original_year, cover_url), favorite_track:tracks!reviews_favorite_track_same_album_fkey(title), review_tags(tag)',
    )
    .in('album_id', [...albumIds])
    .in('user_id', [...memberIds])
    .order('created_at', { ascending: false })
    .limit(30);

  return (reviewRows ?? [])
    .filter((row) => Boolean(row.author?.username && row.album))
    .map((row) => ({
      id: row.id,
      score: Number(row.score),
      body: row.body,
      favoriteTrackTitle: row.favorite_track?.title ?? null,
      tags: (row.review_tags ?? []).map((t) => t.tag as ReviewQuickTag),
      createdAt: row.created_at,
      author: {
        id: row.author!.id,
        username: row.author!.username!,
        displayName: row.author!.display_name,
        avatarUrl: row.author!.avatar_url,
        avatarColor: row.author!.avatar_color,
      },
      album: {
        id: row.album!.id,
        title: row.album!.title,
        artist: row.album!.artist,
        year: resolveAlbumYear(row.album!),
        coverUrl: row.album!.cover_url,
      },
    }));
}

/**
 * Loads full group detail for a member. Returns null if the group does not exist
 * or the viewer is not a member (RLS hides it).
 */
export async function getGroupDetail(
  supabase: SupabaseClient<Database>,
  groupId: string,
  viewerId: string,
  options?: { includeActivity?: boolean },
): Promise<GroupDetailData | null> {
  if (!isUuid(groupId)) {
    return null;
  }

  const [group, membersRes, albumsRes] = await Promise.all([
    getGroupRow(supabase, groupId),
    supabase
      .from('group_members')
      .select(
        'user_id, role, joined_at, rotation_order, profile:profiles!group_members_user_id_fkey(id, username, display_name, avatar_url, avatar_color)',
      )
      .eq('group_id', groupId)
      .order('joined_at', { ascending: true }),
    supabase
      .from('group_album_stats')
      .select(
        'group_id, album_id, deezer_id, title, artist, year, cover_url, added_by, added_by_username, added_by_display_name, added_at, note, member_count, rated_count, average_score, viewer_score',
      )
      .eq('group_id', groupId)
      .order('added_at', { ascending: false }),
  ]);

  if (!group) {
    return null;
  }

  const members: GroupMemberItem[] = [];
  const allMemberIds: string[] = [];
  let viewerRole: GroupRole | null = null;

  for (const row of membersRes.data ?? []) {
    allMemberIds.push(row.user_id);
    const role = parseGroupRole(row.role);
    if (row.user_id === viewerId) {
      viewerRole = role;
    }

    if (!row.profile || !row.profile.username) {
      continue;
    }

    members.push({
      userId: row.user_id,
      role,
      joinedAt: row.joined_at,
      rotationOrder: row.rotation_order,
      username: row.profile.username,
      displayName: row.profile.display_name,
      avatarUrl: row.profile.avatar_url,
      avatarColor: row.profile.avatar_color,
    });
  }

  if (!viewerRole) {
    return null;
  }

  members.sort((a, b) => {
    const roleDiff = ROLE_SORT_WEIGHT[a.role] - ROLE_SORT_WEIGHT[b.role];
    if (roleDiff !== 0) {
      return roleDiff;
    }
    return a.joinedAt.localeCompare(b.joinedAt);
  });

  const rawAlbumRows = albumsRes.data ?? [];
  const albumIds = rawAlbumRows.map((row) => row.album_id);
  const includeActivity = options?.includeActivity ?? true;

  // Fetch visible member scores via reviews RLS (review_visible_to applies automatically)
  // so joint group scores are computed from exact individual scores with zero double-rounding
  // and zero leakage under blind rounds.
  const [visibleScoresRes, tagsRes, activity] = await Promise.all([
    albumIds.length > 0 && allMemberIds.length > 0
      ? supabase
          .from('reviews')
          .select('album_id, user_id, score')
          .in('album_id', albumIds)
          .in('user_id', allMemberIds)
      : Promise.resolve({ data: null }),
    albumIds.length > 0
      ? supabase
          .from('group_album_tags')
          .select('album_id, user_id, created_at')
          .eq('group_id', groupId)
          .in('album_id', albumIds)
          .order('created_at', { ascending: true })
      : Promise.resolve({ data: null, error: null }),
    includeActivity
      ? getGroupActivity(
          supabase,
          albumIds,
          members.map((m) => m.userId),
        )
      : Promise.resolve<GroupActivityItem[]>([]),
  ]);

  const membersById = new Map<string, GroupMemberAvatar>();
  for (const m of members) {
    membersById.set(m.userId, {
      id: m.userId,
      username: m.username,
      displayName: m.displayName,
      avatarUrl: m.avatarUrl,
      avatarColor: m.avatarColor,
    });
  }

  const taggedByAlbumId = new Map<string, GroupMemberAvatar[]>();
  if (!tagsRes.error || !isMissingRelationError(tagsRes.error)) {
    for (const tagRow of tagsRes.data ?? []) {
      const member = membersById.get(tagRow.user_id);
      if (!member) {
        continue;
      }
      const list = taggedByAlbumId.get(tagRow.album_id);
      if (list) {
        if (!list.some((item) => item.id === member.id)) {
          list.push(member);
        }
      } else {
        taggedByAlbumId.set(tagRow.album_id, [member]);
      }
    }
  }

  const reviewsByAlbumId = new Map<string, GroupScoreReviewInput[]>();
  for (const rev of visibleScoresRes.data ?? []) {
    const list = reviewsByAlbumId.get(rev.album_id);
    const entry: GroupScoreReviewInput = {
      userId: rev.user_id,
      score: Number(rev.score),
    };
    if (list) {
      list.push(entry);
    } else {
      reviewsByAlbumId.set(rev.album_id, [entry]);
    }
  }

  const albums: GroupAlbumItem[] = rawAlbumRows.map((row) => {
    const albumGroupScore = toGroupScoreSummary(
      computeGroupScore(allMemberIds, reviewsByAlbumId.get(row.album_id) ?? []),
    );

    return {
      groupId: row.group_id,
      albumId: row.album_id,
      deezerId: row.deezer_id,
      title: row.title,
      artist: row.artist,
      year: row.year,
      coverUrl: row.cover_url,
      addedBy: row.added_by,
      addedByUsername: row.added_by_username,
      addedByDisplayName: row.added_by_display_name,
      addedAt: row.added_at,
      note: row.note,
      memberCount: row.member_count ?? allMemberIds.length,
      ratedCount: row.rated_count ?? 0,
      averageScore:
        row.average_score !== null && row.average_score !== undefined
          ? Number(row.average_score)
          : null,
      viewerScore:
        row.viewer_score !== null && row.viewer_score !== undefined
          ? Number(row.viewer_score)
          : null,
      groupScore: albumGroupScore,
      taggedMembers: taggedByAlbumId.get(row.album_id) ?? [],
    };
  });

  return {
    group: {
      id: group.id,
      name: group.name,
      ownerId: group.owner_id,
      roundsEnabled: group.rounds_enabled,
      roundDurationDays: group.round_duration_days,
      pickerTimeoutHours: group.picker_timeout_hours,
      createdAt: group.created_at,
    },
    viewerRole,
    members,
    allMemberIds,
    albums,
    activity,
  };
}

/**
 * Loads group settings and active invites for owners/admins.
 * Returns null if the group doesn't exist or viewer is not a member.
 */
export async function getGroupSettingsData(
  supabase: SupabaseClient<Database>,
  groupId: string,
  viewerId: string,
): Promise<GroupSettingsData | null> {
  if (!isUuid(groupId)) {
    return null;
  }

  // `group_invites` SELECT RLS enforces `public.is_group_admin(group_id)` so non-admins/non-members
  // safely receive an empty array in parallel with the other settings reads.
  const [group, membersRes, latestRoundRes, invitesRes] = await Promise.all([
    getGroupRow(supabase, groupId),
    supabase
      .from('group_members')
      .select(
        'user_id, role, joined_at, rotation_order, profile:profiles!group_members_user_id_fkey(id, username, display_name, avatar_url, avatar_color)',
      )
      .eq('group_id', groupId)
      .order('rotation_order', { ascending: true })
      .order('joined_at', { ascending: true }),
    supabase
      .from('rounds')
      .select('number, album_id, closes_at')
      .eq('group_id', groupId)
      .order('number', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('group_invites')
      .select(
        'id, group_id, token, created_at, expires_at, max_uses, uses, revoked_at, creator:profiles!group_invites_created_by_fkey(display_name)',
      )
      .eq('group_id', groupId)
      .is('revoked_at', null)
      .order('created_at', { ascending: false }),
  ]);

  if (!group) {
    return null;
  }

  const viewerRow = (membersRes.data ?? []).find((row) => row.user_id === viewerId);
  if (!viewerRow) {
    return null;
  }

  const viewerRole = parseGroupRole(viewerRow.role);
  const rotationMembers: GroupSettingsRotationMember[] = [];
  for (const row of membersRes.data ?? []) {
    if (!row.profile || !row.profile.username) {
      continue;
    }
    rotationMembers.push({
      userId: row.user_id,
      username: row.profile.username,
      displayName: row.profile.display_name,
      avatarUrl: row.profile.avatar_url,
      avatarColor: row.profile.avatar_color,
      rotationOrder: row.rotation_order,
    });
  }

  let activeInvites: GroupInviteItem[] = [];

  if (viewerRole === 'owner' || viewerRole === 'admin') {
    const nowMs = Date.now();
    activeInvites = (invitesRes.data ?? [])
      .map((row) => ({
        id: row.id,
        groupId: row.group_id,
        token: row.token,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        maxUses: row.max_uses,
        uses: row.uses,
        revokedAt: row.revoked_at,
        createdByDisplayName: row.creator?.display_name ?? null,
      }))
      .filter((invite) => isInviteActive(invite, nowMs));
  }

  const latestRound = latestRoundRes.data;
  const hasOpenRound = Boolean(
    latestRound &&
    latestRound.album_id !== null &&
    latestRound.closes_at !== null &&
    Date.parse(latestRound.closes_at) > Date.now(),
  );

  return {
    group: {
      id: group.id,
      name: group.name,
      ownerId: group.owner_id,
      roundsEnabled: group.rounds_enabled,
      roundDurationDays: group.round_duration_days,
      pickerTimeoutHours: group.picker_timeout_hours,
    },
    viewerRole,
    activeInvites,
    rotationMembers,
    hasOpenRound,
    currentRoundNumber: latestRound?.number ?? null,
  };
}

/**
 * Lists the viewer's groups along with whether a specific album is already in each group.
 */
export async function getViewerGroupsForAlbum(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  albumId: string,
): Promise<ViewerGroupAlbumOption[]> {
  if (!isUuid(albumId)) {
    return [];
  }

  const { data, error } = await supabase
    .from('groups')
    .select(
      'id, name, group_members(user_id, role, profile:profiles!group_members_user_id_fkey(id, username, display_name, avatar_url, avatar_color)), group_albums(album_id)',
    )
    .order('name', { ascending: true });

  if (error || !data) {
    return [];
  }

  const options: ViewerGroupAlbumOption[] = [];
  for (const row of data) {
    const members = row.group_members ?? [];
    const viewerMember = members.find((m) => m.user_id === viewerId);
    if (!viewerMember) {
      continue;
    }

    const otherMembers: GroupMemberAvatar[] = [];
    for (const member of members) {
      if (member.user_id === viewerId || !member.profile) {
        continue;
      }
      otherMembers.push({
        id: member.profile.id,
        username: member.profile.username,
        displayName: member.profile.display_name,
        avatarUrl: member.profile.avatar_url,
        avatarColor: member.profile.avatar_color,
      });
    }
    otherMembers.sort((a, b) =>
      a.displayName.localeCompare(b.displayName, 'pt-BR', { sensitivity: 'base' }),
    );

    const hasAlbum = (row.group_albums ?? []).some((ga) => ga.album_id === albumId);
    options.push({
      id: row.id,
      name: row.name,
      viewerRole: parseGroupRole(viewerMember.role),
      memberCount: members.length,
      memberIds: members.map((m) => m.user_id),
      members: otherMembers,
      hasAlbum,
    });
  }

  return options;
}

/**
 * Loads other members of a group (excluding `viewerId`) for indication tagging ("Quem vai gostar?").
 */
export async function getGroupMemberOptions(
  supabase: SupabaseClient<Database>,
  groupId: string,
  viewerId: string,
): Promise<GroupMemberAvatar[]> {
  if (!isUuid(groupId)) {
    return [];
  }

  const { data, error } = await supabase
    .from('group_members')
    .select(
      'user_id, profile:profiles!group_members_user_id_fkey(id, username, display_name, avatar_url, avatar_color)',
    )
    .eq('group_id', groupId);

  if (error || !data) {
    return [];
  }

  const result: GroupMemberAvatar[] = [];
  for (const row of data) {
    if (row.user_id === viewerId || !row.profile) {
      continue;
    }
    result.push({
      id: row.profile.id,
      username: row.profile.username,
      displayName: row.profile.display_name,
      avatarUrl: row.profile.avatar_url,
      avatarColor: row.profile.avatar_color,
    });
  }

  result.sort((a, b) =>
    a.displayName.localeCompare(b.displayName, 'pt-BR', { sensitivity: 'base' }),
  );
  return result;
}

/**
 * Returns the subset of `deezerIds` that are already in `groupId` (members only via RLS).
 */
export async function getGroupExistingDeezerIds(
  supabase: SupabaseClient<Database>,
  groupId: string,
  deezerIds: readonly number[],
): Promise<Set<number>> {
  const existingDeezerIds = new Set<number>();
  if (!isUuid(groupId)) {
    return existingDeezerIds;
  }

  const uniqueIds = Array.from(
    new Set(deezerIds.filter((id) => Number.isSafeInteger(id) && id > 0)),
  );
  if (uniqueIds.length === 0) {
    return existingDeezerIds;
  }

  const { data: statsRows } = await supabase
    .from('group_album_stats')
    .select('deezer_id')
    .eq('group_id', groupId)
    .in('deezer_id', uniqueIds);

  for (const row of statsRows ?? []) {
    existingDeezerIds.add(row.deezer_id);
  }

  return existingDeezerIds;
}

/**
 * Loads group context for `/buscar?grupo=<id>`, including which Deezer IDs from the current
 * search results are already in the group.
 */
export async function getGroupSearchContext(
  supabase: SupabaseClient<Database>,
  groupId: string,
  deezerIds: readonly number[],
): Promise<GroupSearchContext | null> {
  if (!isUuid(groupId)) {
    return null;
  }

  const [group, existingDeezerIds] = await Promise.all([
    getGroupRow(supabase, groupId),
    getGroupExistingDeezerIds(supabase, groupId, deezerIds),
  ]);

  if (!group) {
    return null;
  }

  return {
    id: group.id,
    name: group.name,
    existingDeezerIds,
    members: [],
  };
}

/**
 * Calls the public `preview_invite` RPC through the session client (works for anon and authenticated).
 */
export async function getInvitePreview(
  supabase: SupabaseClient<Database>,
  token: string,
): Promise<InvitePreviewData> {
  const { data, error } = await supabase.rpc('preview_invite', { token });

  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) {
    return {
      groupName: null,
      memberCount: null,
      inviterDisplayName: null,
      inviterAvatarUrl: null,
      inviterAvatarColor: null,
      isValid: false,
      invalidReason: 'not_found',
      alreadyMember: false,
    };
  }

  return {
    groupName: row.group_name ?? null,
    memberCount: row.member_count ?? null,
    inviterDisplayName: row.inviter_display_name ?? null,
    inviterAvatarUrl: row.inviter_avatar_url ?? null,
    inviterAvatarColor: row.inviter_avatar_color ?? null,
    isValid: Boolean(row.is_valid),
    invalidReason: (row.invalid_reason as InviteInvalidReason | null) ?? null,
    alreadyMember: Boolean(row.already_member),
  };
}
