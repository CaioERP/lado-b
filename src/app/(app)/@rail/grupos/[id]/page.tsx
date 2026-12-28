import { Suspense } from 'react';
import { GroupRail, GroupRailSkeleton } from '@/components/groups/group-rail';
import { isUuid } from '@/lib/data/albums';
import { getSessionIdentity } from '@/lib/supabase/server';
import { isPhoneRequest } from '@/lib/ui/device-server';

export const dynamic = 'force-dynamic';

interface GroupRailPageProps {
  params: Promise<{ id: string }>;
}

export default async function GroupRailPage({ params }: GroupRailPageProps) {
  const [session, isPhone, { id }] = await Promise.all([
    getSessionIdentity(),
    isPhoneRequest(),
    params,
  ]);
  if (!session || isPhone || !isUuid(id)) {
    return null;
  }

  return (
    <Suspense fallback={<GroupRailSkeleton />}>
      <GroupRail supabase={session.supabase} groupId={id} viewerId={session.user.id} />
    </Suspense>
  );
}
