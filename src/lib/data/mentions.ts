import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  extractReviewMentionIds,
  type ResolvedReviewMentions,
} from '@/lib/domain/mentions';
import type { Database } from '@/lib/supabase/database.types';

export type { ResolvedReviewMentions };

/**
 * Batch-resolves every @pessoa and #disco token found across a list of review bodies.
 * Issues zero DB queries when no review contains mention tokens.
 */
export async function resolveReviewMentionsForBodies(
  supabase: SupabaseClient<Database>,
  bodies: readonly (string | null | undefined)[],
): Promise<ResolvedReviewMentions> {
  const { userIds, albumIds, deezerIds } = extractReviewMentionIds(bodies);
  if (userIds.length === 0 && albumIds.length === 0 && deezerIds.length === 0) {
    return { users: {}, albums: {}, deezerAlbums: {} };
  }

  const [usersRes, albumsRes, deezerAlbumsRes] = await Promise.all([
    userIds.length > 0
      ? supabase
          .from('profiles')
          .select('id, username, display_name')
          .in('id', userIds)
          .not('username', 'is', null)
      : Promise.resolve({ data: null }),
    albumIds.length > 0
      ? supabase.from('albums').select('id, title').in('id', albumIds)
      : Promise.resolve({ data: null }),
    deezerIds.length > 0
      ? supabase.from('albums').select('id, deezer_id, title').in('deezer_id', deezerIds)
      : Promise.resolve({ data: null }),
  ]);

  const users: ResolvedReviewMentions['users'] = {};
  for (const row of usersRes.data ?? []) {
    if (!row.username) {
      continue;
    }
    users[row.id.toLowerCase()] = {
      username: row.username,
      displayName: row.display_name,
    };
  }

  const albums: ResolvedReviewMentions['albums'] = {};
  for (const row of albumsRes.data ?? []) {
    albums[row.id.toLowerCase()] = {
      id: row.id,
      title: row.title,
    };
  }

  const deezerAlbums: NonNullable<ResolvedReviewMentions['deezerAlbums']> = {};
  for (const row of deezerAlbumsRes.data ?? []) {
    deezerAlbums[row.deezer_id] = {
      id: row.id,
      title: row.title,
    };
  }

  return { users, albums, deezerAlbums };
}
