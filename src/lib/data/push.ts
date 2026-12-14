import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { isValidNotificationKind, type NotificationKind } from '@/lib/domain/social';
import type { Database } from '@/lib/supabase/database.types';

export interface UserPushSettings {
  subscribedEndpoints: string[];
  subscriptionCount: number;
  disabledKinds: NotificationKind[];
}

/**
 * Loads the signed-in user's own push subscription endpoints and disabled notification kinds via RLS.
 */
export async function getUserPushSettings(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<UserPushSettings> {
  const [subsRes, prefsRes] = await Promise.all([
    supabase
      .from('push_subscriptions')
      .select('endpoint')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase.from('push_preferences').select('disabled_kinds').eq('user_id', userId).maybeSingle(),
  ]);

  const subscribedEndpoints = (subsRes.data ?? []).map((row) => row.endpoint);
  const rawDisabled = prefsRes.data?.disabled_kinds ?? [];
  const disabledKinds = rawDisabled.filter((kind): kind is NotificationKind =>
    isValidNotificationKind(kind),
  );

  return {
    subscribedEndpoints,
    subscriptionCount: subscribedEndpoints.length,
    disabledKinds,
  };
}
