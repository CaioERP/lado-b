import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RetrospectiveView } from '@/components/retention/retrospective-view';
import { getCurrentSession, resolveFallbackDisplayName } from '@/lib/data/profiles';
import { getPersonalRetrospective } from '@/lib/data/retention';
import { parseRetroPeriod } from '@/lib/domain/retention';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Retrospectiva',
};

interface RetrospectivaPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function RetrospectivaPage({ searchParams }: RetrospectivaPageProps) {
  const session = await getCurrentSession();
  if (!session) {
    redirect('/login?next=/retrospectiva');
  }

  const query = await searchParams;
  const period = parseRetroPeriod(query.periodo);
  const data = await getPersonalRetrospective(session.supabase, period);

  if (!data) {
    redirect('/login');
  }

  const ownerLabel = resolveFallbackDisplayName(session.user, session.profile);

  return (
    <RetrospectiveView
      mode="personal"
      basePath="/retrospectiva"
      ownerLabel={ownerLabel}
      period={period}
      data={data}
    />
  );
}
