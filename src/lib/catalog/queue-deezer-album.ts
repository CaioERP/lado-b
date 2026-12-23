import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { insertListenQueueRow } from '@/lib/actions/queue-insert';
import { importOrGetAlbumByDeezerId } from '@/lib/catalog/import-album';
import type { Database } from '@/lib/supabase/database.types';

export type QueueDeezerAlbumResult =
  | { ok: true; albumId: string; added: boolean }
  | { ok: false; kind: 'import' | 'insert'; message?: string };

/**
 * Shared server-only flow to import a Deezer album on demand and insert it into `listen_queue`.
 */
export async function importAndQueueDeezerAlbum(
  supabase: SupabaseClient<Database>,
  input: {
    userId: string;
    deezerAlbumId: number;
    recommendedBy?: string | null;
  },
): Promise<QueueDeezerAlbumResult> {
  const importResult = await importOrGetAlbumByDeezerId(input.deezerAlbumId);
  if (!importResult.ok) {
    return { ok: false, kind: 'import', message: importResult.message };
  }

  const insertResult = await insertListenQueueRow(supabase, {
    userId: input.userId,
    albumId: importResult.albumId,
    recommendedBy: input.recommendedBy,
  });
  if (!insertResult.ok) {
    return { ok: false, kind: 'insert' };
  }

  return { ok: true, albumId: importResult.albumId, added: insertResult.added };
}
