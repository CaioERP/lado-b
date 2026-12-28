import { PersonalRetroRightRail } from '@/components/retention/retro-right-rail';
import { getCachedPersonalRetrospective } from '@/lib/data/retention';
import { getRetroRpcRefTime, parseRetroPeriod, parseRetroRef } from '@/lib/domain/retention';
import { getLocale } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { isPhoneRequest } from '@/lib/ui/device-server';

export const dynamic = 'force-dynamic';

interface RetrospectivaRailPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function RetrospectivaRailPage({ searchParams }: RetrospectivaRailPageProps) {
  const [identity, isPhone, query, locale] = await Promise.all([
    getSessionIdentity(),
    isPhoneRequest(),
    searchParams,
    getLocale(),
  ]);
  if (!identity || isPhone) {
    return null;
  }

  const period = parseRetroPeriod(query.periodo);
  const { refDate, isCurrent } = parseRetroRef(period, query.em);
  const refTimeIso = getRetroRpcRefTime(period, refDate, isCurrent)?.toISOString() ?? null;

  const data = await getCachedPersonalRetrospective(identity.supabase, period, refTimeIso);
  if (!data) {
    return null;
  }

  return <PersonalRetroRightRail data={data} locale={locale} />;
}
