import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { isUuid } from '@/lib/data/albums';
import { getAlbumGroupComparison, type AlbumGroupComparisonData } from '@/lib/data/match';
import { parseGroupRole, type GroupRole } from '@/lib/domain/group';
import {
  deriveRoundState,
  isPickerDeadlineExpired,
  type RoundState,
} from '@/lib/domain/round';
import type { Database } from '@/lib/supabase/database.types';

export interface RoundAlbumSummary {
  id: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
}

export interface RoundPickerSummary {
  id: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
}

export interface RoundProgressMember {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  rotationOrder: number;
  hasReviewed: boolean;
}

export interface GroupRoundListItem {
  id: string;
  groupId: string;
  number: number;
  state: RoundState;
  album: RoundAlbumSummary | null;
  picker: RoundPickerSummary | null;
  pickerDeadline: string;
  opensAt: string | null;
  closesAt: string | null;
  createdAt: string;
  /** Visible average score for closed rounds (computed strictly from RLS-filtered reviews). */
  averageScore: number | null;
  ratedCount: number;
}

export interface GroupRoundsOverview {
  roundsEnabled: boolean;
  /** Latest round (awaiting_pick, open, or most recently closed) for the top Surface block. */
  featuredRound: GroupRoundListItem | null;
  /** Per-member boolean participation for the featured round when it is open. */
  featuredProgress: RoundProgressMember[];
  /** Whether the viewer has already rated the featured open round's album. */
  viewerHasReviewedFeatured: boolean;
  /** All rounds for this group, newest first. */
  rounds: GroupRoundListItem[];
  /** Album ID of the currently open round, if any. */
  openRoundAlbumId: string | null;
}

export interface RoundPageData {
  group: {
    id: string;
    name: string;
    roundsEnabled: boolean;
    roundDurationDays: number;
    pickerTimeoutHours: number;
  };
  viewerRole: GroupRole;
  round: {
    id: string;
    number: number;
    state: RoundState;
    album: RoundAlbumSummary | null;
    picker: RoundPickerSummary | null;
    pickerDeadline: string;
    opensAt: string | null;
    closesAt: string | null;
    createdAt: string;
  };
  /** Boolean-only participation for every member (never contains scores). */
  progress: RoundProgressMember[];
  viewerHasReviewed: boolean;
  /** True only when closed OR open and viewer has already rated. */
  canSeeScores: boolean;
  /** Null whenever canSeeScores is false so hidden scores never reach the client. */
  comparison: AlbumGroupComparisonData | null;
}

export interface OpenAlbumRoundLink {
  roundId: string;
  groupId: string;
  groupName: string;
  roundNumber: number;
  closesAt: string;
}

export interface RoundPickContext {
  roundId: string;
  groupId: string;
  groupName: string;
  roundNumber: number;
  pickerDeadline: string;
}

/**
 * Lazy advancement entrypoint called on group and round page loads.
 * Ignores errors for non-members (RLS will hide the group anyway).
 */
export async function advanceGroupRounds(
  supabase: SupabaseClient<Database>,
  groupId: string,
): Promise<void> {
  if (!isUuid(groupId)) {
    return;
  }

  await supabase.rpc('advance_group_rounds', { group_id: groupId });
}

export async function getRoundProgress(
  supabase: SupabaseClient<Database>,
  roundId: string,
): Promise<RoundProgressMember[]> {
  if (!isUuid(roundId)) {
    return [];
  }

  const { data, error } = await supabase.rpc('round_progress', { round_id: roundId });
  if (error || !data) {
    return [];
  }

  const items: RoundProgressMember[] = [];
  for (const row of data) {
    if (!row.username) {
      continue;
    }
    items.push({
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      avatarColor: row.avatar_color,
      rotationOrder: row.rotation_order,
      hasReviewed: Boolean(row.has_reviewed),
    });
  }

  return items;
}

/**
 * Advances the group's rounds lazily and loads the featured round block + full round history.
 */
export async function getGroupRoundsOverview(
  supabase: SupabaseClient<Database>,
  groupId: string,
  viewerId: string,
  roundsEnabled: boolean,
  memberIds: readonly string[],
): Promise<GroupRoundsOverview> {
  if (!isUuid(groupId)) {
    return {
      roundsEnabled,
      featuredRound: null,
      featuredProgress: [],
      viewerHasReviewedFeatured: false,
      rounds: [],
      openRoundAlbumId: null,
    };
  }

  await advanceGroupRounds(supabase, groupId);

  const { data: rows, error } = await supabase
    .from('rounds')
    .select(
      'id, group_id, number, album_id, picker_id, picker_deadline, opens_at, closes_at, created_at, album:albums!rounds_album_id_fkey(id, title, artist, year, cover_url), picker:profiles!rounds_picker_id_fkey(id, username, display_name, avatar_url, avatar_color)',
    )
    .eq('group_id', groupId)
    .order('number', { ascending: false });

  if (error || !rows || rows.length === 0) {
    return {
      roundsEnabled,
      featuredRound: null,
      featuredProgress: [],
      viewerHasReviewedFeatured: false,
      rounds: [],
      openRoundAlbumId: null,
    };
  }

  const nowMs = Date.now();
  const baseRounds: GroupRoundListItem[] = rows.map((row) => {
    const state = deriveRoundState(
      {
        albumId: row.album_id,
        pickerDeadline: row.picker_deadline,
        opensAt: row.opens_at,
        closesAt: row.closes_at,
      },
      nowMs,
    );

    return {
      id: row.id,
      groupId: row.group_id,
      number: row.number,
      state,
      album: row.album
        ? {
            id: row.album.id,
            title: row.album.title,
            artist: row.album.artist,
            year: row.album.year,
            coverUrl: row.album.cover_url,
          }
        : null,
      picker: row.picker
        ? {
            id: row.picker.id,
            username: row.picker.username,
            displayName: row.picker.display_name,
            avatarUrl: row.picker.avatar_url,
            avatarColor: row.picker.avatar_color,
          }
        : null,
      pickerDeadline: row.picker_deadline,
      opensAt: row.opens_at,
      closesAt: row.closes_at,
      createdAt: row.created_at,
      averageScore: null,
      ratedCount: 0,
    };
  });

  // Compute visible averages for closed rounds in a single batched query (reviews RLS applies).
  const closedAlbumIds = Array.from(
    new Set(
      baseRounds
        .filter((r) => r.state === 'closed' && r.album !== null)
        .map((r) => r.album!.id),
    ),
  );

  if (closedAlbumIds.length > 0 && memberIds.length > 0) {
    const { data: reviewRows } = await supabase
      .from('reviews')
      .select('album_id, score')
      .in('album_id', closedAlbumIds)
      .in('user_id', [...memberIds]);

    const aggByAlbumId = new Map<string, { sum: number; count: number }>();
    for (const rev of reviewRows ?? []) {
      const current = aggByAlbumId.get(rev.album_id) ?? { sum: 0, count: 0 };
      current.sum += Number(rev.score);
      current.count += 1;
      aggByAlbumId.set(rev.album_id, current);
    }

    for (const round of baseRounds) {
      if (round.state === 'closed' && round.album) {
        const agg = aggByAlbumId.get(round.album.id);
        if (agg && agg.count > 0) {
          round.ratedCount = agg.count;
          round.averageScore = Math.round((agg.sum / agg.count) * 10) / 10;
        }
      }
    }
  }

  const featuredRound = baseRounds[0] ?? null;
  let featuredProgress: RoundProgressMember[] = [];
  let viewerHasReviewedFeatured = false;

  if (featuredRound && featuredRound.state === 'open') {
    featuredProgress = await getRoundProgress(supabase, featuredRound.id);
    viewerHasReviewedFeatured = featuredProgress.some(
      (member) => member.userId === viewerId && member.hasReviewed,
    );
  }

  const openRound = baseRounds.find((r) => r.state === 'open' && r.album !== null) ?? null;

  return {
    roundsEnabled,
    featuredRound,
    featuredProgress,
    viewerHasReviewedFeatured,
    rounds: baseRounds,
    openRoundAlbumId: openRound?.album?.id ?? null,
  };
}

/**
 * Loads the full round screen `/grupos/[id]/rodadas/[number]`.
 * Advances group rounds first, fetches boolean participation via round_progress(),
 * and ONLY queries reviews/comparison when the viewer is permitted to see scores.
 */
export async function getRoundPageData(
  supabase: SupabaseClient<Database>,
  groupId: string,
  roundNumber: number,
  viewerId: string,
): Promise<RoundPageData | null> {
  if (!isUuid(groupId) || !Number.isInteger(roundNumber) || roundNumber < 1) {
    return null;
  }

  await advanceGroupRounds(supabase, groupId);

  const [groupRes, roundRes, memberRes] = await Promise.all([
    supabase
      .from('groups')
      .select('id, name, rounds_enabled, round_duration_days, picker_timeout_hours')
      .eq('id', groupId)
      .maybeSingle(),
    supabase
      .from('rounds')
      .select(
        'id, group_id, number, album_id, picker_id, picker_deadline, opens_at, closes_at, created_at, album:albums!rounds_album_id_fkey(id, title, artist, year, cover_url), picker:profiles!rounds_picker_id_fkey(id, username, display_name, avatar_url, avatar_color)',
      )
      .eq('group_id', groupId)
      .eq('number', roundNumber)
      .maybeSingle(),
    supabase
      .from('group_members')
      .select('role')
      .eq('group_id', groupId)
      .eq('user_id', viewerId)
      .maybeSingle(),
  ]);

  if (groupRes.error || !groupRes.data || roundRes.error || !roundRes.data || !memberRes.data) {
    return null;
  }

  const viewerRole = parseGroupRole(memberRes.data.role);

  const row = roundRes.data;
  const state = deriveRoundState({
    albumId: row.album_id,
    pickerDeadline: row.picker_deadline,
    opensAt: row.opens_at,
    closesAt: row.closes_at,
  });

  const progress = await getRoundProgress(supabase, row.id);
  const viewerHasReviewed = progress.some(
    (member) => member.userId === viewerId && member.hasReviewed,
  );

  // Defense-in-depth: never even query scores while the round is blind for this viewer.
  const canSeeScores =
    row.album !== null && (state === 'closed' || (state === 'open' && viewerHasReviewed));

  const comparison =
    canSeeScores && row.album
      ? await getAlbumGroupComparison(supabase, row.album.id, groupId, progress.length)
      : null;

  return {
    group: {
      id: groupRes.data.id,
      name: groupRes.data.name,
      roundsEnabled: groupRes.data.rounds_enabled,
      roundDurationDays: groupRes.data.round_duration_days,
      pickerTimeoutHours: groupRes.data.picker_timeout_hours,
    },
    viewerRole,
    round: {
      id: row.id,
      number: row.number,
      state,
      album: row.album
        ? {
            id: row.album.id,
            title: row.album.title,
            artist: row.album.artist,
            year: row.album.year,
            coverUrl: row.album.cover_url,
          }
        : null,
      picker: row.picker
        ? {
            id: row.picker.id,
            username: row.picker.username,
            displayName: row.picker.display_name,
            avatarUrl: row.picker.avatar_url,
            avatarColor: row.picker.avatar_color,
          }
        : null,
      pickerDeadline: row.picker_deadline,
      opensAt: row.opens_at,
      closesAt: row.closes_at,
      createdAt: row.created_at,
    },
    progress,
    viewerHasReviewed,
    canSeeScores,
    comparison,
  };
}

/**
 * Returns currently open rounds for `albumId` across groups the viewer belongs to.
 * Used on the album page to link directly to the blind round / reveal after rating.
 */
export async function getOpenRoundsForAlbum(
  supabase: SupabaseClient<Database>,
  albumId: string,
): Promise<OpenAlbumRoundLink[]> {
  if (!isUuid(albumId)) {
    return [];
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('rounds')
    .select('id, group_id, number, opens_at, closes_at, group:groups!rounds_group_id_fkey(id, name)')
    .eq('album_id', albumId)
    .lte('opens_at', nowIso)
    .gt('closes_at', nowIso)
    .order('closes_at', { ascending: true });

  if (error || !data) {
    return [];
  }

  const links: OpenAlbumRoundLink[] = [];
  for (const row of data) {
    if (!row.group || !row.closes_at) {
      continue;
    }
    links.push({
      roundId: row.id,
      groupId: row.group.id,
      groupName: row.group.name,
      roundNumber: row.number,
      closesAt: row.closes_at,
    });
  }

  return links;
}

/**
 * Validates round-pick mode in `/buscar?grupo=<id>&rodada=<roundId>`.
 * Advances the group's rounds first so an expired picker loses their turn immediately.
 */
export async function getRoundPickContext(
  supabase: SupabaseClient<Database>,
  groupId: string,
  roundId: string,
  viewerId: string,
): Promise<RoundPickContext | null> {
  if (!isUuid(groupId) || !isUuid(roundId)) {
    return null;
  }

  await advanceGroupRounds(supabase, groupId);

  const { data, error } = await supabase
    .from('rounds')
    .select(
      'id, group_id, number, album_id, picker_id, picker_deadline, group:groups!rounds_group_id_fkey(id, name)',
    )
    .eq('id', roundId)
    .eq('group_id', groupId)
    .maybeSingle();

  if (error || !data || !data.group) {
    return null;
  }

  if (
    data.album_id !== null ||
    data.picker_id !== viewerId ||
    isPickerDeadlineExpired(data.picker_deadline)
  ) {
    return null;
  }

  return {
    roundId: data.id,
    groupId: data.group.id,
    groupName: data.group.name,
    roundNumber: data.number,
    pickerDeadline: data.picker_deadline,
  };
}
