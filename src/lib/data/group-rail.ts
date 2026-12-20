import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { isUuid } from '@/lib/data/albums';
import { getGroupRow } from '@/lib/data/groups';
import { getGroupMatchRanking, type GroupMatchRankingItem } from '@/lib/data/match';
import { getRoundProgress, type RoundProgressMember } from '@/lib/data/rounds';
import { topViewerMatches } from '@/lib/domain/group-page';
import { deriveRoundState } from '@/lib/domain/round';
import type { Database } from '@/lib/supabase/database.types';

export interface GroupRailActiveRound {
  id: string;
  number: number;
  /** Boolean-only participation from `round_progress`; never contains scores. */
  progress: RoundProgressMember[];
}

export interface GroupRailData {
  activeRound: GroupRailActiveRound | null;
  topMatches: GroupMatchRankingItem[];
}

/**
 * Loads the desktop right rail for `/grupos/[id]`: the open round's blind-safe member checklist
 * (if an open round exists) and the viewer's top 3 matches in the group.
 * Returns null when the group does not exist or is hidden by RLS.
 */
export async function getGroupRailData(
  supabase: SupabaseClient<Database>,
  groupId: string,
  viewerId: string,
): Promise<GroupRailData | null> {
  if (!isUuid(groupId)) {
    return null;
  }

  const group = await getGroupRow(supabase, groupId);
  if (!group) {
    return null;
  }

  const [latestRoundRes, ranking] = await Promise.all([
    supabase
      .from('rounds')
      .select('id, number, album_id, picker_deadline, opens_at, closes_at, closed_early_by')
      .eq('group_id', groupId)
      .order('number', { ascending: false })
      .limit(1)
      .maybeSingle(),
    getGroupMatchRanking(supabase, groupId),
  ]);

  let activeRound: GroupRailActiveRound | null = null;
  const latestRound = latestRoundRes.data;
  if (latestRound) {
    const state = deriveRoundState({
      albumId: latestRound.album_id,
      pickerDeadline: latestRound.picker_deadline,
      opensAt: latestRound.opens_at,
      closesAt: latestRound.closes_at,
      closedEarlyBy: latestRound.closed_early_by,
    });
    if (state === 'open') {
      const progress = await getRoundProgress(supabase, latestRound.id);
      if (progress.length > 0) {
        activeRound = {
          id: latestRound.id,
          number: latestRound.number,
          progress,
        };
      }
    }
  }

  return {
    activeRound,
    topMatches: topViewerMatches(ranking, viewerId, 3),
  };
}
