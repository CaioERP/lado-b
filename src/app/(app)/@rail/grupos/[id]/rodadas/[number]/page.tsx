import { Suspense } from 'react';
import { RoundRail, RoundRailSkeleton } from '@/components/rounds/round-rail';
import { isUuid } from '@/lib/data/albums';
import { getLocale } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { isPhoneRequest } from '@/lib/ui/device-server';

export const dynamic = 'force-dynamic';

interface RoundRailPageProps {
  params: Promise<{ id: string; number: string }>;
}

function parseRoundNumber(raw: string): number | null {
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return null;
  }
  return parsed;
}

export default async function RoundRailPage({ params }: RoundRailPageProps) {
  const [session, isPhone, locale, { id, number }] = await Promise.all([
    getSessionIdentity(),
    isPhoneRequest(),
    getLocale(),
    params,
  ]);
  const roundNumber = parseRoundNumber(number);
  if (!session || isPhone || !isUuid(id) || roundNumber === null) {
    return null;
  }

  return (
    <Suspense fallback={<RoundRailSkeleton />}>
      <RoundRail
        supabase={session.supabase}
        groupId={id}
        roundNumber={roundNumber}
        viewerId={session.user.id}
        locale={locale}
      />
    </Suspense>
  );
}
