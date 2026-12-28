import { MatchRightRail } from '@/components/match/match-right-rail';
import { getMatchPageData } from '@/lib/data/match';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { isPhoneRequest } from '@/lib/ui/device-server';

export const dynamic = 'force-dynamic';

interface MatchRailPageProps {
  params: Promise<{ username: string }>;
}

export default async function MatchRailPage({ params }: MatchRailPageProps) {
  const [{ username }, identity, isPhone, locale] = await Promise.all([
    params,
    getSessionIdentity(),
    isPhoneRequest(),
    getLocale(),
  ]);
  if (!identity || isPhone) {
    return null;
  }

  // Shares the same cached loader and client reference as the main page.
  const data = await getMatchPageData(identity.supabase, identity.user.id, username);
  if (!data) {
    return null;
  }

  return (
    <TranslationsProvider namespaces={['trending']}>
      <MatchRightRail data={data} locale={locale} />
    </TranslationsProvider>
  );
}
