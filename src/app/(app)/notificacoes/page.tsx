import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentSession } from '@/lib/data/profiles';
import { getNotificationsList } from '@/lib/data/social';
import { NotificationsList } from './notifications-list';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Notificações',
};

export default async function NotificationsPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect('/login');
  }

  const items = await getNotificationsList(session.supabase, session.user.id);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="display-condensed text-headline text-papel">Notificações</h1>
      </header>

      <NotificationsList initialItems={items} />
    </div>
  );
}
