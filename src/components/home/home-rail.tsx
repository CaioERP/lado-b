import type { SupabaseClient } from '@supabase/supabase-js';
import { HomeOpenRounds } from '@/components/rounds/home-open-rounds';
import { TrendingRailPeople } from '@/components/trending/trending-rail';
import { getViewerActiveRounds, type ViewerActiveRoundCard } from '@/lib/data/rounds';
import { getTrendingRailData, type TrendingRailData } from '@/lib/data/trending';
import type { Database } from '@/lib/supabase/database.types';

interface HomeRailProps {
  supabase: SupabaseClient<Database>;
  viewerId: string;
}

/** Desktop right rail (xl+) on Início: open rounds + who to follow. */
export async function HomeRail({ supabase, viewerId }: HomeRailProps) {
  const [activeRounds, data] = await Promise.all([
    getViewerActiveRounds(supabase, viewerId).catch((): ViewerActiveRoundCard[] => []),
    getTrendingRailData(supabase, viewerId).catch(
      (): TrendingRailData => ({
        albums: [],
        people: [],
      }),
    ),
  ]);

  if (activeRounds.length === 0 && data.people.length === 0) {
    return null;
  }

  return (
    <div data-testid="home-rail" className="space-y-4">
      <HomeOpenRounds rounds={activeRounds} variant="rail" />
      <TrendingRailPeople people={data.people} headingId="home-rail-people-heading" />
    </div>
  );
}
