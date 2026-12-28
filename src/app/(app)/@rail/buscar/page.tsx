import { Suspense } from 'react';
import { RecentSearches } from '@/components/search/recent-searches';
import {
  TrendingRail,
  TrendingRailPeople,
  TrendingRailSkeleton,
} from '@/components/trending/trending-rail';
import { isUuid } from '@/lib/data/albums';
import { getGroupRow } from '@/lib/data/groups';
import { getTrendingRailData, type TrendingRailData } from '@/lib/data/trending';
import { normalizeUnifiedSearchQuery } from '@/lib/domain/search';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getSessionIdentity } from '@/lib/supabase/server';
import { isPhoneRequest } from '@/lib/ui/device-server';

export const dynamic = 'force-dynamic';

interface BuscarRailPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

export default async function BuscarRailPage({ searchParams }: BuscarRailPageProps) {
  const [session, isPhone, params] = await Promise.all([
    getSessionIdentity(),
    isPhoneRequest(),
    searchParams,
  ]);
  if (!session || isPhone) {
    return null;
  }

  const rawGroupId = firstParam(params.grupo).trim();
  const candidateGroupId = isUuid(rawGroupId) ? rawGroupId : null;
  const groupRow = candidateGroupId ? await getGroupRow(session.supabase, candidateGroupId) : null;

  if (groupRow) {
    return (
      <Suspense fallback={<TrendingRailSkeleton />}>
        <TrendingRail supabase={session.supabase} viewerId={session.user.id} />
      </Suspense>
    );
  }

  const query = normalizeUnifiedSearchQuery(firstParam(params.q));
  if (query.length > 0) {
    return (
      <TranslationsProvider namespaces={['search']}>
        <RecentSearches userId={session.user.id} variant="rail" />
        <Suspense fallback={<TrendingRailSkeleton />}>
          <TrendingRail supabase={session.supabase} viewerId={session.user.id} />
        </Suspense>
      </TranslationsProvider>
    );
  }

  const data = await getTrendingRailData(session.supabase, session.user.id).catch(
    (): TrendingRailData => ({ albums: [], people: [] }),
  );
  if (data.people.length === 0) {
    return null;
  }

  return <TrendingRailPeople people={data.people} />;
}
