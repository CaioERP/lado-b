import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { RetrospectiveView } from '@/components/retention/retrospective-view';
import { isUuid } from '@/lib/data/albums';
import { getGroupRow } from '@/lib/data/groups';
import { getGroupRetrospective } from '@/lib/data/retention';
import { parseRetroPeriod } from '@/lib/domain/retention';
import { getSessionIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface GroupRetrospectivaPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: GroupRetrospectivaPageProps): Promise<Metadata> {
  const [{ id }, session] = await Promise.all([params, getSessionIdentity()]);
  if (!isUuid(id)) {
    return { title: 'Retrospectiva do grupo' };
  }

  if (!session) {
    return { title: 'Retrospectiva do grupo' };
  }

  const group = await getGroupRow(session.supabase, id);
  if (!group) {
    return { title: 'Grupo não encontrado' };
  }

  return { title: `Retrospectiva · ${group.name}` };
}

export default async function GroupRetrospectivaPage({
  params,
  searchParams,
}: GroupRetrospectivaPageProps) {
  const [session, { id }, query] = await Promise.all([
    getSessionIdentity(),
    params,
    searchParams,
  ]);
  if (!session) {
    redirect('/login');
  }

  if (!isUuid(id)) {
    notFound();
  }

  const period = parseRetroPeriod(query.periodo);

  const [group, data] = await Promise.all([
    getGroupRow(session.supabase, id),
    getGroupRetrospective(session.supabase, id, period),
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
      data={data}
    />
  );
}
