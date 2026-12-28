import { GroupRetroRightRail } from '@/components/retention/retro-right-rail';
import { isUuid } from '@/lib/data/albums';
import { getGroupRow } from '@/lib/data/groups';
import { getCachedGroupRetrospective } from '@/lib/data/retention';
import { getRetroRpcRefTime, parseRetroPeriod, parseRetroRef } from '@/lib/domain/retention';
import { getLocale } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { isPhoneRequest } from '@/lib/ui/device-server';

export const dynamic = 'force-dynamic';

interface GroupRetrospectivaRailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function GroupRetrospectivaRailPage({
  params,
  searchParams,
}: GroupRetrospectivaRailPageProps) {
  const [identity, isPhone, { id }, query, locale] = await Promise.all([
    getSessionIdentity(),
    isPhoneRequest(),
    params,
    searchParams,
    getLocale(),
  ]);
  if (!identity || isPhone || !isUuid(id)) {
    return null;
  }

  const period = parseRetroPeriod(query.periodo);
  const { refDate, isCurrent } = parseRetroRef(period, query.em);
  const refTimeIso = getRetroRpcRefTime(period, refDate, isCurrent)?.toISOString() ?? null;

  const [group, data] = await Promise.all([
    getGroupRow(identity.supabase, id),
    getCachedGroupRetrospective(identity.supabase, id, period, refTimeIso),
  ]);

  if (!group || !data) {
    return null;
  }

  return <GroupRetroRightRail groupId={group.id} data={data} locale={locale} />;
}
