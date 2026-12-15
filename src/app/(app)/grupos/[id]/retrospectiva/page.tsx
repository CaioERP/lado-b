import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { RetrospectiveView } from '@/components/retention/retrospective-view';
import { isUuid } from '@/lib/data/albums';
import { getGroupRow } from '@/lib/data/groups';
import { getGroupRetrospective } from '@/lib/data/retention';
import { parseRetroPeriod } from '@/lib/domain/retention';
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
