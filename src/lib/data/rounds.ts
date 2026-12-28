import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { isUuid, type TrackRow } from '@/lib/data/albums';
import { getGroupRow } from '@/lib/data/groups';
import { getAlbumGroupComparison, type AlbumGroupComparisonData } from '@/lib/data/match';
import { resolveAlbumYear } from '@/lib/domain/album';
import { canManageGroup, parseGroupRole, type GroupRole } from '@/lib/domain/group';
import {
  computeGroupScore,
  toGroupScoreSummary,
  type GroupScoreResult,
  type GroupScoreReviewInput,
  type GroupScoreSummary,
} from '@/lib/domain/group-score';
import { summarizeGroupTrackAverages, type GroupTrackAverage } from '@/lib/domain/round';
import { canShareRoundCard } from '@/lib/domain/round-card';
import {
  deriveRoundState,
  resolveRoundStatus,
  toRoundRecord,
  type RoundState,
  type RoundStatus,
} from '@/lib/domain/round-status';
import {
  computeGroupFavoriteTrack,
  type GroupFavoriteTrack,
  type TrackSummaryInput,
} from '@/lib/domain/track-rating';
import type { Database } from '@/lib/supabase/database.types';

export interface RoundAlbumSummary {
  id: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  deezerUrl?: string | null;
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
  pickerRotationOrder: number | null;
  pickerDeadline: string;
  opensAt: string | null;
  closesAt: string | null;
  createdAt: string;
  /** Visible average score for closed rounds (computed strictly from RLS-filtered reviews). */
  averageScore: number | null;
  /** Joint group score for closed rounds only when every current member has rated. */
  groupScore: GroupScoreSummary | null;
  ratedCount: number;
}

export interface GroupRoundsOverview {
  roundsEnabled: boolean;
  /** Latest round (awaiting_pick, open, or most recently closed) for the top Surface block. */
  featuredRound: GroupRoundListItem | null;
  /** Resolved status of the featured round for the viewer, or null when there is no round. */
  featuredStatus: RoundStatus | null;
  /** Per-member boolean participation for the featured round when it is open. */
  featuredProgress: RoundProgressMember[];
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
    pickerRotationOrder: number | null;
    pickerDeadline: string;
    opensAt: string | null;
    closesAt: string | null;
    allRatedAt: string | null;
    closedEarlyById: string | null;
    closedEarlyBy: {
      id: string;
      displayName: string;
    } | null;
    createdAt: string;
  };
  /** Boolean-only participation for every member (never contains scores). */
  progress: RoundProgressMember[];
  /** Resolved viewer permissions and state for this round. */
  status: RoundStatus;
  /** Null whenever status.canSeeScores is false so hidden scores never reach the client. */
  comparison: AlbumGroupComparisonData | null;
  /** Joint group score computation from visible current-member reviews; null whenever blind. */
  groupScore: GroupScoreResult | null;
  /** Highest-averaged track among group members' visible ratings (min 2), or null if blind / none. */
  favoriteTrack: GroupFavoriteTrack | null;
  /** Album tracks metadata (never contains scores). */
  tracks: TrackRow[];
  /** Per-track group average scores strictly from current group members; empty whenever blind. */
  trackGroupAverages: Record<string, GroupTrackAverage>;
  /**
   * Real next round (`number + 1`), loaded only when the current round is closed. `null` when it does
   * not exist yet; `'unknown'` when the lookup failed, so nobody mistakes an error for "not created".
   */
  nextRound:
    | {
        number: number;
        state: RoundState;
        pickerId: string | null;
        pickerName: string | null;
      }
    | 'unknown'
    | null;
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

export type ViewerActiveRoundActionState = 'needs_pick' | 'needs_rating' | 'already_rated';

export interface ViewerActiveRoundCard {
  roundId: string;
  groupId: string;
  groupName: string;
  roundNumber: number;
  actionState: ViewerActiveRoundActionState;
  album: RoundAlbumSummary | null;
  pickerDeadline: string;
  closesAt: string | null;
  ratedCount: number;
  memberCount: number;
}

export interface RoundCardRating {
  displayName: string;
  avatarColor: string;
  score: number;
}

export interface RoundCardData {
  roundNumber: number;
  groupName: string;
  album: {
    title: string;
    artist: string;
    year: number | null;
    coverUrl: string | null;
  };
  mean: number;
  ratedCount: number;
  memberCount: number;
  ratings: RoundCardRating[];
}

const advancedGroups = cache(() => new Map<string, Promise<void>>());

/**
 * Lazy advancement entrypoint called on group and round page loads.
 * Memoized per request by `groupId` so concurrent/repeated loaders run the RPC at most once.
 * Ignores errors for non-members (RLS will hide the group anyway).
 */
export function ensureGroupRoundsAdvanced(
  supabase: SupabaseClient<Database>,
  groupId: string,
): Promise<void> {
  if (!isUuid(groupId)) {
    return Promise.resolve();
  }

  const byGroup = advancedGroups();
  const existing = byGroup.get(groupId);
  if (existing) {
    return existing;
  }

  const promise = (async () => {
    await supabase.rpc('advance_group_rounds', { group_id: groupId });
  })();
  byGroup.set(groupId, promise);
  return promise;
}

export const getRoundProgress = cache(
  async (supabase: SupabaseClient<Database>, roundId: string): Promise<RoundProgressMember[]> => {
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
  },
);

/**
 * Advances the group's rounds lazily (at most once per group per request)
 * and loads the featured round block + full round history.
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
      featuredStatus: null,
      featuredProgress: [],
      rounds: [],
      openRoundAlbumId: null,
    };
  }

  await ensureGroupRoundsAdvanced(supabase, groupId);

  const { data: rows, error } = await supabase
    .from('rounds')
    .select(
      'id, group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at, closed_early_by, created_at, album:albums!rounds_album_id_fkey(id, title, artist, year, original_year, cover_url), picker:profiles!rounds_picker_id_fkey(id, username, display_name, avatar_url, avatar_color)',
    )
    .eq('group_id', groupId)
    .order('number', { ascending: false });

  if (error || !rows || rows.length === 0) {
    return {
      roundsEnabled,
      featuredRound: null,
      featuredStatus: null,
      featuredProgress: [],
      rounds: [],
      openRoundAlbumId: null,
    };
  }

  const nowMs = Date.now();
  const baseRounds: GroupRoundListItem[] = rows.map((row) => {
    const state = deriveRoundState(toRoundRecord(row), nowMs);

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
            year: resolveAlbumYear(row.album),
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
      pickerRotationOrder: row.picker_rotation_order,
      pickerDeadline: row.picker_deadline,
      opensAt: row.opens_at,
      closesAt: row.closes_at,
      createdAt: row.created_at,
      averageScore: null,
      groupScore: null,
      ratedCount: 0,
    };
  });

  // Compute visible averages for closed rounds (reviews RLS applies) and featured open-round
  // participation progress concurrently — they do not depend on each other.
  const closedAlbumIds = Array.from(
    new Set(
      baseRounds.filter((r) => r.state === 'closed' && r.album !== null).map((r) => r.album!.id),
    ),
  );
  const featuredRound = baseRounds[0] ?? null;

  const [closedReviewsRes, featuredProgress] = await Promise.all([
    closedAlbumIds.length > 0 && memberIds.length > 0
      ? supabase
          .from('reviews')
          .select('album_id, user_id, score')
          .in('album_id', closedAlbumIds)
          .in('user_id', [...memberIds])
      : Promise.resolve({ data: null }),
    featuredRound && featuredRound.state === 'open'
      ? getRoundProgress(supabase, featuredRound.id)
      : Promise.resolve<RoundProgressMember[]>([]),
  ]);

  if (closedReviewsRes.data) {
    const reviewsByAlbumId = new Map<string, GroupScoreReviewInput[]>();
    const aggByAlbumId = new Map<string, { sum: number; count: number }>();
    for (const rev of closedReviewsRes.data) {
      const score = Number(rev.score);
      const current = aggByAlbumId.get(rev.album_id) ?? { sum: 0, count: 0 };
      current.sum += score;
      current.count += 1;
      aggByAlbumId.set(rev.album_id, current);

      const list = reviewsByAlbumId.get(rev.album_id);
      const entry: GroupScoreReviewInput = { userId: rev.user_id, score };
      if (list) {
        list.push(entry);
      } else {
        reviewsByAlbumId.set(rev.album_id, [entry]);
      }
    }

    for (const round of baseRounds) {
      if (round.state === 'closed' && round.album) {
        const agg = aggByAlbumId.get(round.album.id);
        if (agg && agg.count > 0) {
          round.ratedCount = agg.count;
          round.averageScore = Math.round((agg.sum / agg.count) * 10) / 10;
        }
        round.groupScore = toGroupScoreSummary(
          computeGroupScore(memberIds, reviewsByAlbumId.get(round.album.id) ?? []),
        );
      }
    }
  }

  const featuredRow = rows[0] ?? null;
  const featuredHasReviewed =
    featuredRound !== null && featuredRound.state === 'open'
      ? (featuredProgress.find((member) => member.userId === viewerId)?.hasReviewed ?? null)
      : null;
  const featuredStatus = featuredRow
    ? resolveRoundStatus(
        toRoundRecord(featuredRow),
        { userId: viewerId, hasReviewed: featuredHasReviewed },
        nowMs,
      )
    : null;

  const openRound = baseRounds.find((r) => r.state === 'open' && r.album !== null) ?? null;

  return {
    roundsEnabled,
    featuredRound,
    featuredStatus,
    featuredProgress,
    rounds: baseRounds,
    openRoundAlbumId: openRound?.album?.id ?? null,
  };
}

/**
 * Loads the full round screen `/grupos/[id]/rodadas/[number]`.
 * Advances group rounds first, fetches boolean participation via round_progress(),
 * and ONLY queries reviews/comparison when the viewer is permitted to see scores.
 * Request-memoized via React `cache()` so `page.tsx` and `@rail` share one load.
 */
export const getRoundPageData = cache(
  async (
    supabase: SupabaseClient<Database>,
    groupId: string,
    roundNumber: number,
    viewerId: string,
  ): Promise<RoundPageData | null> => {
    if (!isUuid(groupId) || !Number.isInteger(roundNumber) || roundNumber < 1) {
      return null;
    }

    // `advance_group_rounds` never modifies `groups` or `group_members`, so those reads run in
    // parallel with lazy advancement; `rounds` waits until advancement settles.
    const [, group, membersRes] = await Promise.all([
      ensureGroupRoundsAdvanced(supabase, groupId),
      getGroupRow(supabase, groupId),
      supabase.from('group_members').select('user_id, role').eq('group_id', groupId),
    ]);

    const groupMemberRows = membersRes.data ?? [];
    const viewerMemberRow = groupMemberRows.find((m) => m.user_id === viewerId) ?? null;

    if (!group || !viewerMemberRow) {
      return null;
    }

    const currentMemberIds = groupMemberRows.map((m) => m.user_id);

    const roundRes = await supabase
      .from('rounds')
      .select(
        'id, group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at, all_rated_at, closed_early_by, created_at, album:albums!rounds_album_id_fkey(id, title, artist, year, original_year, cover_url, deezer_url), picker:profiles!rounds_picker_id_fkey(id, username, display_name, avatar_url, avatar_color), closed_early_by_profile:profiles!rounds_closed_early_by_fkey(id, display_name)',
      )
      .eq('group_id', groupId)
      .eq('number', roundNumber)
      .maybeSingle();

    if (roundRes.error || !roundRes.data) {
      return null;
    }

    const viewerRole = parseGroupRole(viewerMemberRow.role);
    const viewerCanManage = canManageGroup(viewerRole);

    const row = roundRes.data;
    const record = toRoundRecord(row);
    // One clock for the whole load, so round.state and status.state cannot disagree.
    const nowMs = Date.now();
    const state = deriveRoundState(record, nowMs);

    let progress: RoundProgressMember[];
    let status: RoundStatus;
    let comparison: AlbumGroupComparisonData | null;
    let groupScore: GroupScoreResult | null = null;
    let favoriteTrack: GroupFavoriteTrack | null = null;
    let tracks: TrackRow[] = [];
    let trackGroupAverages: Record<string, GroupTrackAverage> = {};
    let nextRound: RoundPageData['nextRound'] = null;

    const loadAlbumTracks = (albumId: string) =>
      supabase
        .from('tracks')
        .select('id, album_id, deezer_id, disc_number, position, title, duration_s')
        .eq('album_id', albumId)
        .order('disc_number', { ascending: true })
        .order('position', { ascending: true });

    const loadVisibleAlbumTrackRatings = (albumId: string) =>
      supabase
        .from('track_ratings')
        .select(
          'user_id, track_id, score, track:tracks!track_ratings_track_same_album_fkey(id, title, disc_number, position)',
        )
        .eq('album_id', albumId);

    const computeTrackGroupStats = (
      ratingRows: Array<{
        user_id: string;
        track_id: string;
        score: number;
        track: { id: string; title: string; disc_number: number; position: number } | null;
      }> | null,
      memberIds: readonly string[],
    ): {
      favoriteTrack: GroupFavoriteTrack | null;
      trackGroupAverages: Record<string, GroupTrackAverage>;
    } => {
      if (!ratingRows || ratingRows.length === 0 || memberIds.length === 0) {
        return { favoriteTrack: null, trackGroupAverages: {} };
      }

      const memberSet = new Set(memberIds);
      const tracksMap = new Map<string, TrackSummaryInput>();
      const groupRows: Array<{ trackId: string; score: number }> = [];
      const memberRatingRows: Array<{ userId: string; trackId: string; score: number }> = [];

      for (const item of ratingRows) {
        if (!memberSet.has(item.user_id) || !item.track) {
          continue;
        }
        const score = Number(item.score);
        if (!tracksMap.has(item.track.id)) {
          tracksMap.set(item.track.id, {
            id: item.track.id,
            title: item.track.title,
            discNumber: item.track.disc_number,
            position: item.track.position,
          });
        }
        groupRows.push({ trackId: item.track_id, score });
        memberRatingRows.push({ userId: item.user_id, trackId: item.track_id, score });
      }

      return {
        favoriteTrack: computeGroupFavoriteTrack(groupRows, Array.from(tracksMap.values())),
        trackGroupAverages: summarizeGroupTrackAverages(memberRatingRows, memberIds),
      };
    };

    if (state === 'closed' && row.album !== null) {
      // Closed rounds are always revealed, so progress, comparison, tracks, track ratings, and next round load concurrently.
      const [loadedProgress, loadedComparison, tracksRes, trackRatingsRes, nextRoundRes] =
        await Promise.all([
          getRoundProgress(supabase, row.id),
          getAlbumGroupComparison(supabase, row.album.id, groupId),
          loadAlbumTracks(row.album.id),
          loadVisibleAlbumTrackRatings(row.album.id),
          supabase
            .from('rounds')
            .select(
              'number, album_id, picker_id, picker_deadline, opens_at, closes_at, closed_early_by, picker:profiles!rounds_picker_id_fkey(display_name)',
            )
            .eq('group_id', groupId)
            .eq('number', roundNumber + 1)
            .maybeSingle(),
        ]);
      progress = loadedProgress;
      const hasReviewed =
        progress.find((member) => member.userId === viewerId)?.hasReviewed ?? null;
      status = resolveRoundStatus(
        record,
        { userId: viewerId, canManageGroup: viewerCanManage, hasReviewed },
        nowMs,
      );
      tracks = tracksRes.data ?? [];
      comparison =
        loadedComparison.ratings.length === 0 && loadedComparison.memberCount === 0
          ? { ...loadedComparison, memberCount: currentMemberIds.length }
          : loadedComparison;
      groupScore = computeGroupScore(currentMemberIds, comparison.ratings);
      const trackStats = computeTrackGroupStats(
        trackRatingsRes.data,
        progress.map((member) => member.userId),
      );
      favoriteTrack = trackStats.favoriteTrack;
      trackGroupAverages = trackStats.trackGroupAverages;

      if (nextRoundRes.error) {
        nextRound = 'unknown';
      } else if (nextRoundRes.data) {
        const nextRow = nextRoundRes.data;
        nextRound = {
          number: nextRow.number,
          state: deriveRoundState(toRoundRecord(nextRow)),
          pickerId: nextRow.picker_id,
          pickerName: nextRow.picker?.display_name ?? null,
        };
      }
    } else {
      const [loadedProgress, tracksRes] = await Promise.all([
        getRoundProgress(supabase, row.id),
        row.album ? loadAlbumTracks(row.album.id) : Promise.resolve({ data: null }),
      ]);
      progress = loadedProgress;
      tracks = tracksRes.data ?? [];
      const hasReviewed =
        progress.find((member) => member.userId === viewerId)?.hasReviewed ?? null;
      status = resolveRoundStatus(
        record,
        { userId: viewerId, canManageGroup: viewerCanManage, hasReviewed },
        nowMs,
      );

      // Defense-in-depth: never even query scores or track ratings while an open round is blind for this viewer.
      if (status.canSeeScores && row.album) {
        const [loadedComparison, trackRatingsRes] = await Promise.all([
          getAlbumGroupComparison(supabase, row.album.id, groupId, currentMemberIds.length),
          loadVisibleAlbumTrackRatings(row.album.id),
        ]);
        comparison = loadedComparison;
        groupScore = computeGroupScore(currentMemberIds, comparison.ratings);
        const trackStats = computeTrackGroupStats(
          trackRatingsRes.data,
          progress.map((member) => member.userId),
        );
        favoriteTrack = trackStats.favoriteTrack;
        trackGroupAverages = trackStats.trackGroupAverages;
      } else {
        comparison = null;
        groupScore = null;
        favoriteTrack = null;
        trackGroupAverages = {};
      }
    }

    return {
      group: {
        id: group.id,
        name: group.name,
        roundsEnabled: group.rounds_enabled,
        roundDurationDays: group.round_duration_days,
        pickerTimeoutHours: group.picker_timeout_hours,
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
              year: resolveAlbumYear(row.album),
              coverUrl: row.album.cover_url,
              deezerUrl: row.album.deezer_url,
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
        pickerRotationOrder: row.picker_rotation_order,
        pickerDeadline: row.picker_deadline,
        opensAt: row.opens_at,
        closesAt: row.closes_at,
        allRatedAt: row.all_rated_at,
        closedEarlyById: row.closed_early_by,
        closedEarlyBy: row.closed_early_by_profile
          ? {
              id: row.closed_early_by_profile.id,
              displayName: row.closed_early_by_profile.display_name,
            }
          : null,
        createdAt: row.created_at,
      },
      progress,
      status,
      comparison,
      groupScore,
      favoriteTrack,
      tracks,
      trackGroupAverages,
      nextRound,
    };
  },
);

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
    .select(
      'id, group_id, number, opens_at, closes_at, group:groups!rounds_group_id_fkey(id, name)',
    )
    .eq('album_id', albumId)
    .lte('opens_at', nowIso)
    .gt('closes_at', nowIso)
    .is('closed_early_by', null)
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
 * For round-pick mode: which OTHER current members already rated each searched album
 * (Deezer id → display names in rotation order). Only `user_id` is read from reviews, never
 * scores, and reviews RLS still applies, so blind reviews elsewhere stay hidden.
 */
export async function getMembersWhoRatedByDeezerIds(
  supabase: SupabaseClient<Database>,
  groupId: string,
  viewerId: string,
  deezerIds: readonly number[],
): Promise<Map<number, string[]>> {
  const result = new Map<number, string[]>();
  const uniqueIds = Array.from(
    new Set(deezerIds.filter((id) => Number.isSafeInteger(id) && id > 0)),
  );
  if (!isUuid(groupId) || uniqueIds.length === 0) {
    return result;
  }

  const { data: memberRows, error: membersError } = await supabase
    .from('group_members')
    .select(
      'user_id, rotation_order, joined_at, profile:profiles!group_members_user_id_fkey(display_name)',
    )
    .eq('group_id', groupId)
    .neq('user_id', viewerId)
    .order('rotation_order', { ascending: true })
    .order('joined_at', { ascending: true });

  if (membersError || !memberRows || memberRows.length === 0) {
    return result;
  }

  const otherMembers = memberRows.flatMap((m) =>
    m.profile ? [{ userId: m.user_id, displayName: m.profile.display_name }] : [],
  );
  if (otherMembers.length === 0) {
    return result;
  }

  const { data: albumRows, error: albumsError } = await supabase
    .from('albums')
    .select('deezer_id, reviews(user_id)')
    .in('deezer_id', uniqueIds)
    .in(
      'reviews.user_id',
      otherMembers.map((m) => m.userId),
    );

  if (albumsError || !albumRows) {
    return result;
  }

  for (const row of albumRows) {
    const raterIds = new Set(
      (Array.isArray(row.reviews) ? row.reviews : []).map((rev) => rev.user_id),
    );
    const names = otherMembers.filter((m) => raterIds.has(m.userId)).map((m) => m.displayName);
    if (names.length > 0) {
      result.set(row.deezer_id, names);
    }
  }

  return result;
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

  await ensureGroupRoundsAdvanced(supabase, groupId);

  const { data, error } = await supabase
    .from('rounds')
    .select(
      'id, group_id, number, album_id, picker_id, picker_deadline, opens_at, closes_at, closed_early_by, group:groups!rounds_group_id_fkey(id, name)',
    )
    .eq('id', roundId)
    .eq('group_id', groupId)
    .maybeSingle();

  if (error || !data || !data.group) {
    return null;
  }

  if (resolveRoundStatus(toRoundRecord(data), { userId: viewerId }).action !== 'pick') {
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

/**
 * Loads active rounds across all groups the viewer belongs to for the Home round cards
 * and the mobile "Grupos" navigation pending badge.
 *
 * Strictly blind-safe: queries only `rounds` metadata and boolean participation from
 * `round_progress()` — never reads reviews or scores.
 * Request-memoized via React `cache()` so `layout.tsx` and `page.tsx` share one load.
 */
export const getViewerActiveRounds = cache(
  async (
    supabase: SupabaseClient<Database>,
    viewerId: string,
  ): Promise<ViewerActiveRoundCard[]> => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const { data: rows, error } = await supabase
      .from('rounds')
      .select(
        'id, group_id, number, album_id, picker_id, picker_deadline, opens_at, closes_at, closed_early_by, group:groups!rounds_group_id_fkey(id, name, rounds_enabled), album:albums!rounds_album_id_fkey(id, title, artist, year, original_year, cover_url)',
      )
      .or(`closes_at.gt.${nowIso},album_id.is.null`)
      .order('closes_at', { ascending: true, nullsFirst: true });

    if (error || !rows || rows.length === 0) {
      return [];
    }

    type Candidate = {
      row: (typeof rows)[number];
      record: ReturnType<typeof toRoundRecord>;
      initialStatus: RoundStatus;
    };

    const candidates: Candidate[] = [];
    for (const row of rows) {
      if (!row.group) {
        continue;
      }

      const record = toRoundRecord(row);
      const initialStatus = resolveRoundStatus(record, { userId: viewerId }, nowMs);

      if (
        (initialStatus.state === 'open' && row.album !== null) ||
        initialStatus.action === 'pick'
      ) {
        candidates.push({ row, record, initialStatus });
      }
    }

    if (candidates.length === 0) {
      return [];
    }

    const progressLists = await Promise.all(
      candidates.map((candidate) =>
        candidate.initialStatus.state === 'open'
          ? getRoundProgress(supabase, candidate.row.id)
          : Promise.resolve<RoundProgressMember[]>([]),
      ),
    );

    const cards: ViewerActiveRoundCard[] = [];
    for (let i = 0; i < candidates.length; i += 1) {
      const { row, record, initialStatus } = candidates[i]!;
      const progress = progressLists[i] ?? [];
      const group = row.group!;

      if (initialStatus.action === 'pick') {
        cards.push({
          roundId: row.id,
          groupId: group.id,
          groupName: group.name,
          roundNumber: row.number,
          actionState: 'needs_pick',
          album: null,
          pickerDeadline: row.picker_deadline,
          closesAt: null,
          ratedCount: 0,
          memberCount: 0,
        });
        continue;
      }

      const hasReviewed = progress.find((m) => m.userId === viewerId)?.hasReviewed ?? null;
      const status = resolveRoundStatus(record, { userId: viewerId, hasReviewed }, nowMs);
      const ratedCount = progress.filter((m) => m.hasReviewed).length;
      const album = row.album!;

      cards.push({
        roundId: row.id,
        groupId: group.id,
        groupName: group.name,
        roundNumber: row.number,
        actionState: status.action === 'rated' ? 'already_rated' : 'needs_rating',
        album: {
          id: album.id,
          title: album.title,
          artist: album.artist,
          year: resolveAlbumYear(album),
          coverUrl: album.cover_url,
        },
        pickerDeadline: row.picker_deadline,
        closesAt: row.closes_at,
        ratedCount,
        memberCount: progress.length,
      });
    }

    const priority: Record<ViewerActiveRoundActionState, number> = {
      needs_pick: 0,
      needs_rating: 1,
      already_rated: 2,
    };

    cards.sort((a, b) => {
      if (priority[a.actionState] !== priority[b.actionState]) {
        return priority[a.actionState] - priority[b.actionState];
      }
      const aDeadline = Date.parse(a.closesAt ?? a.pickerDeadline);
      const bDeadline = Date.parse(b.closesAt ?? b.pickerDeadline);
      return (
        (Number.isFinite(aDeadline) ? aDeadline : 0) - (Number.isFinite(bDeadline) ? bDeadline : 0)
      );
    });

    return cards;
  },
);

/**
 * Loads the data needed to render a shareable PNG card for a closed round with >= 2 ratings.
 * Strictly uses the caller's session client and `getRoundPageData`, returning null for open rounds,
 * awaiting-pick rounds, non-members, or rounds with fewer than 2 ratings.
 */
export async function getRoundCardData(
  supabase: SupabaseClient<Database>,
  roundId: string,
  viewerId: string,
): Promise<RoundCardData | null> {
  if (!isUuid(roundId)) {
    return null;
  }

  const { data: roundLookup, error } = await supabase
    .from('rounds')
    .select('group_id, number')
    .eq('id', roundId)
    .maybeSingle();

  if (error || !roundLookup) {
    return null;
  }

  const pageData = await getRoundPageData(
    supabase,
    roundLookup.group_id,
    roundLookup.number,
    viewerId,
  );

  if (!pageData || !pageData.round.album || !pageData.comparison) {
    return null;
  }

  if (!canShareRoundCard(pageData.round.state, pageData.comparison.ratingCount)) {
    return null;
  }

  const ratings: RoundCardRating[] = pageData.comparison.ratings.map((item) => ({
    displayName: item.displayName,
    avatarColor: item.avatarColor,
    score: item.score,
  }));

  const fallbackMean =
    ratings.reduce((sum, item) => sum + item.score, 0) / Math.max(1, ratings.length);
  const mean =
    pageData.groupScore?.isComplete && pageData.groupScore.score !== null
      ? pageData.groupScore.score
      : (pageData.comparison.mean ?? fallbackMean);

  return {
    roundNumber: pageData.round.number,
    groupName: pageData.group.name,
    album: {
      title: pageData.round.album.title,
      artist: pageData.round.album.artist,
      year: pageData.round.album.year,
      coverUrl: pageData.round.album.coverUrl,
    },
    mean,
    ratedCount: pageData.comparison.ratingCount,
    memberCount: pageData.groupScore?.memberCount ?? pageData.comparison.memberCount,
    ratings,
  };
}
