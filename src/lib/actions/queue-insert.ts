import type { SupabaseClient } from '@supabase/supabase-js';
import { isQueueItemVisible } from '@/lib/domain/listen-queue';
import type { Database } from '@/lib/supabase/database.types';

export interface InsertListenQueueInput {
  userId: string;
  albumId: string;
  recommendedBy?: string | null;
}

/**
 * Inserts an album into `listen_queue`, keeping repeated inserts idempotent while replacing
 * legacy hidden rows (albums rated after they were previously queued) so re-queuing surfaces them.
 */
export async function insertListenQueueRow(
  supabase: SupabaseClient<Database>,
  input: InsertListenQueueInput,
): Promise<{ ok: true } | { ok: false }> {
  const payload: { user_id: string; album_id: string; recommended_by?: string | null } = {
    user_id: input.userId,
    album_id: input.albumId,
  };
  if (input.recommendedBy) {
    payload.recommended_by = input.recommendedBy;
  }

  const { error: insertError } = await supabase.from('listen_queue').insert(payload);

  if (!insertError) {
    return { ok: true };
  }

  if (insertError.code !== '23505') {
    return { ok: false };
  }

  const [queuedRes, reviewRes] = await Promise.all([
    supabase
      .from('listen_queue')
      .select('added_at')
      .eq('user_id', input.userId)
      .eq('album_id', input.albumId)
      .maybeSingle(),
    supabase
      .from('reviews')
      .select('created_at')
      .eq('user_id', input.userId)
      .eq('album_id', input.albumId)
      .maybeSingle(),
  ]);

  if (
    queuedRes.data &&
    !isQueueItemVisible(queuedRes.data.added_at, reviewRes.data?.created_at ?? null)
  ) {
    const { error: staleError } = await supabase
      .from('listen_queue')
      .delete()
      .eq('user_id', input.userId)
      .eq('album_id', input.albumId);

    const { error: readdError } = staleError
      ? { error: staleError }
      : await supabase.from('listen_queue').insert(payload);

    if (readdError && readdError.code !== '23505') {
      return { ok: false };
    }
  }

  return { ok: true };
}
