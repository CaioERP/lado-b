import { TrendingPeople } from '@/components/trending/trending-people';
import { getTrendingPageData } from '@/lib/data/trending';
import { parseTrendingSort } from '@/lib/domain/trending';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getSessionIdentity } from '@/lib/supabase/server';
import { isPhoneRequest } from '@/lib/ui/device-server';

export const dynamic = 'force-dynamic';

interface EmAltaRailPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function EmAltaRailPage({ searchParams }: EmAltaRailPageProps) {
  const [session, isPhone, query] = await Promise.all([
    getSessionIdentity(),
    isPhoneRequest(),
    searchParams,
  ]);
  if (!session || isPhone) {
    return null;
  }

  const sort = parseTrendingSort(query.ordem);
  const data = await getTrendingPageData(session.supabase, session.user.id, sort);
  if (data.reviewers.length === 0) {
    return null;
  }

  return (
    <TranslationsProvider namespaces={['trending', 'profile']}>
      <TrendingPeople reviewers={data.reviewers} variant="rail" />
    </TranslationsProvider>
  );
}
