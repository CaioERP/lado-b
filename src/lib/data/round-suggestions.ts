import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { isUuid } from '@/lib/data/albums';
import { getViewerListenQueue } from '@/lib/data/reviews';
import { resolveAlbumYear } from '@/lib/domain/album';
import {
  buildRoundSuggestions,
  type RoundIndicationCandidate,
  type RoundSuggestion,
} from '@/lib/domain/round-suggestions';
import type { Database } from '@/lib/supabase/database.types';

/**
 * Loads round-pick suggestions for a user picking in `groupId`, reading the viewer's queue,
 * group album indications, and albums already played in rounds of the group in parallel.
 *
 * Fail-closed on `rounds`: if we cannot verify which albums were already played, no suggestions
 * are returned so previously played albums are never suggested.
 */
export async function getRoundPickSuggestions(
  supabase: SupabaseClient<Database>,
  groupId: string,
  viewerId: string,
): Promise<{ queue: RoundSuggestion[]; indications: RoundSuggestion[] }> {
  if (!isUuid(groupId)) {
    return { queue: [], indications: [] };
  }

  const [queueItems, indicationsRes, roundsRes] = await Promise.all([
    getViewerListenQueue(supabase, viewerId).catch(() => []),
    supabase
      .from('group_album_stats')
      .select(
        'album_id, deezer_id, title, artist, year, cover_url, added_by, added_by_display_name, added_at, rated_count, viewer_score',
      )
      .eq('group_id', groupId),
    supabase.from('rounds').select('album_id').eq('group_id', groupId).not('album_id', 'is', null),
  ]);

  if (roundsRes.error || !roundsRes.data) {
    return { queue: [], indications: [] };
  }

  const playedAlbumIds = new Set<string>();
  for (const row of roundsRes.data) {
    if (row.album_id) {
      playedAlbumIds.add(row.album_id);
    }
  }

  const queue: RoundSuggestion[] = queueItems.map((item) => ({
    albumId: item.albumId,
    deezerId: item.album.deezerId,
    title: item.album.title,
    artist: item.album.artist,
    year: item.album.year,
    coverUrl: item.album.coverUrl,
    viewerScore: item.viewerScore,
    suggestedBy: item.recommendedBy?.displayName ?? null,
  }));

  const indications: RoundIndicationCandidate[] =
    indicationsRes.error || !indicationsRes.data
      ? []
      : indicationsRes.data.map((row) => ({
          albumId: row.album_id,
          deezerId: row.deezer_id,
          title: row.title,
          artist: row.artist,
          year: resolveAlbumYear({ year: row.year }),
          coverUrl: row.cover_url,
          viewerScore:
            row.viewer_score !== null && row.viewer_score !== undefined
              ? Number(row.viewer_score)
              : null,
          suggestedBy: row.added_by === viewerId ? null : (row.added_by_display_name ?? null),
          ratedCount: row.rated_count ?? 0,
          addedAt: row.added_at,
        }));

  return buildRoundSuggestions({
    queue,
    indications,
    playedAlbumIds,
  });
}
