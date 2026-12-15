import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RetrospectiveView } from '@/components/retention/retrospective-view';
import { getCurrentSession, resolveFallbackDisplayName } from '@/lib/data/profiles';
import { getPersonalRetrospective } from '@/lib/data/retention';
import { parseRetroPeriod } from '@/lib/domain/retention';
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

  const period = parseRetroPeriod(query.periodo);
  const [session, data] = await Promise.all([
    getCurrentSession(),
    getPersonalRetrospective(identity.supabase, period),
  ]);

  if (!session || !data) {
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
