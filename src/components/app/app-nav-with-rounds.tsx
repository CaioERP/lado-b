import type { SupabaseClient } from '@supabase/supabase-js';
import { AppNav } from '@/components/app/app-nav';
import { getViewerActiveRounds } from '@/lib/data/rounds';
import type { Database } from '@/lib/supabase/database.types';

interface AppNavWithRoundsProps {
  supabase: SupabaseClient<Database>;
  viewerId: string;
  username: string;
  variant: 'sidebar' | 'bottom';
  unreadNotifications?: number;
}

/**
 * Async server wrapper around `AppNav` that resolves active round badges inside `<Suspense>`
 * so the shell renders without waiting for rounds queries.
 */
export async function AppNavWithRounds({
  supabase,
  viewerId,
  username,
  variant,
  unreadNotifications,
}: AppNavWithRoundsProps) {
  const pendingRoundRatings = await getViewerActiveRounds(supabase, viewerId)
    .then((rounds) => rounds.filter((round) => round.actionState === 'needs_rating').length)
    .catch(() => 0);

  return (
    <AppNav
      username={username}
      variant={variant}
      unreadNotifications={unreadNotifications}
      pendingRoundRatings={pendingRoundRatings}
    />
  );
}
