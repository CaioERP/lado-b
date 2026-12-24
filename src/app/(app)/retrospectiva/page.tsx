import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RetrospectiveView } from '@/components/retention/retrospective-view';
import { getCachedPersonalRetrospective, getCachedRetrospectiveWall } from '@/lib/data/retention';
import {
  getRetroNeighbors,
  getRetroPeriodBounds,
  getRetroRpcRefTime,
  parseRetroPeriod,
  parseRetroRef,
  parseRetroTodos,
  RETRO_WALL_INITIAL_LIMIT,
} from '@/lib/domain/retention';
import { getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('retrospective');
  return {
    title: t('metadataTitle'),
  };
}

interface RetrospectivaPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function RetrospectivaPage({ searchParams }: RetrospectivaPageProps) {
  const [identity, query] = await Promise.all([getSessionIdentity(), searchParams]);
  if (!identity) {
    redirect('/login?next=/retrospectiva');
  }

  const now = new Date();
  const period = parseRetroPeriod(query.periodo);
  const { refDate, key: emKey, isCurrent } = parseRetroRef(period, query.em, now);
  const showAllWall = parseRetroTodos(query.todos);
  const neighbors = getRetroNeighbors(period, refDate, now);
  const refTimeIso = getRetroRpcRefTime(period, refDate, isCurrent)?.toISOString() ?? null;
  const bounds = getRetroPeriodBounds(period, refDate);
  const wallLimit = showAllWall ? null : RETRO_WALL_INITIAL_LIMIT + 2;

  const [data, wallItems] = await Promise.all([
    getCachedPersonalRetrospective(identity.supabase, period, refTimeIso),
    getCachedRetrospectiveWall(
      identity.supabase,
      identity.user.id,
      bounds.start ? bounds.start.toISOString() : null,
      bounds.end ? bounds.end.toISOString() : null,
      wallLimit,
    ),
  ]);

  if (!data) {
    redirect('/login');
  }

  return (
    <RetrospectiveView
      mode="personal"
      basePath="/retrospectiva"
      period={period}
      refDate={refDate}
      emKey={emKey}
      isCurrent={isCurrent}
      neighbors={neighbors}
      now={now}
      data={data}
      wallItems={wallItems}
      showAllWall={showAllWall}
    />
  );
}
