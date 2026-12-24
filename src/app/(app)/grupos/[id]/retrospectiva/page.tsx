import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { RetrospectiveView } from '@/components/retention/retrospective-view';
import { isUuid } from '@/lib/data/albums';
import { getGroupRow } from '@/lib/data/groups';
import { getCachedGroupRetrospective } from '@/lib/data/retention';
import {
  getRetroNeighbors,
  getRetroRpcRefTime,
  parseRetroPeriod,
  parseRetroRef,
} from '@/lib/domain/retention';
import { getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface GroupRetrospectivaPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: GroupRetrospectivaPageProps): Promise<Metadata> {
  const [{ id }, session, t] = await Promise.all([
    params,
    getSessionIdentity(),
    getTranslations('groups'),
  ]);
  if (!isUuid(id)) {
    return { title: t('metadataRetroTitle') };
  }

  if (!session) {
    return { title: t('metadataRetroTitle') };
  }

  const group = await getGroupRow(session.supabase, id);
  if (!group) {
    return { title: t('metadataNotFound') };
  }

  return { title: t('metadataRetroForGroup', { name: group.name }) };
}

export default async function GroupRetrospectivaPage({
  params,
  searchParams,
}: GroupRetrospectivaPageProps) {
  const [session, { id }, query] = await Promise.all([getSessionIdentity(), params, searchParams]);
  if (!session) {
    redirect('/login');
  }

  if (!isUuid(id)) {
    notFound();
  }

  const now = new Date();
  const period = parseRetroPeriod(query.periodo);
  const { refDate, key: emKey, isCurrent } = parseRetroRef(period, query.em, now);
  const neighbors = getRetroNeighbors(period, refDate, now);
  const refTimeIso = getRetroRpcRefTime(period, refDate, isCurrent)?.toISOString() ?? null;

  const [group, data] = await Promise.all([
    getGroupRow(session.supabase, id),
    getCachedGroupRetrospective(session.supabase, id, period, refTimeIso),
  ]);

  if (!group || !data) {
    notFound();
  }

  return (
    <RetrospectiveView
      mode="group"
      basePath={`/grupos/${group.id}/retrospectiva`}
      groupId={group.id}
      groupName={group.name}
      period={period}
      refDate={refDate}
      emKey={emKey}
      isCurrent={isCurrent}
      neighbors={neighbors}
      now={now}
      data={data}
    />
  );
}
