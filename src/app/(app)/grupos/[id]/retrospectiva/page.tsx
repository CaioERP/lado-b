import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { RetrospectiveView } from '@/components/retention/retrospective-view';
import { isUuid } from '@/lib/data/albums';
import { getCurrentSession } from '@/lib/data/profiles';
import { getGroupRetrospective } from '@/lib/data/retention';
import { parseRetroPeriod } from '@/lib/domain/retention';

export const dynamic = 'force-dynamic';

interface GroupRetrospectivaPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: GroupRetrospectivaPageProps): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id)) {
    return { title: 'Retrospectiva do grupo' };
  }

  const session = await getCurrentSession();
  if (!session) {
    return { title: 'Retrospectiva do grupo' };
  }

  const { data } = await session.supabase
    .from('groups')
    .select('name')
    .eq('id', id)
    .maybeSingle();

  if (!data) {
    return { title: 'Grupo não encontrado' };
  }

  return { title: `Retrospectiva · ${data.name}` };
}

export default async function GroupRetrospectivaPage({
  params,
  searchParams,
}: GroupRetrospectivaPageProps) {
  const session = await getCurrentSession();
  if (!session) {
    redirect('/login');
  }

  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) {
    notFound();
  }

  const period = parseRetroPeriod(query.periodo);

  const [groupRes, data] = await Promise.all([
    session.supabase.from('groups').select('id, name').eq('id', id).maybeSingle(),
    getGroupRetrospective(session.supabase, id, period),
  ]);

  if (!groupRes.data || !data) {
    notFound();
  }

  return (
    <RetrospectiveView
      mode="group"
      basePath={`/grupos/${groupRes.data.id}/retrospectiva`}
      groupId={groupRes.data.id}
      groupName={groupRes.data.name}
      period={period}
      data={data}
    />
  );
}
