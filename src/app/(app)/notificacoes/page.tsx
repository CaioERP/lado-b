import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getNotificationsList } from '@/lib/data/social';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { NotificationsList } from './notifications-list';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notifications');
  return {
    title: t('metadataTitle'),
  };
}

export default async function NotificationsPage() {
  const [session, locale] = await Promise.all([getSessionIdentity(), getLocale()]);
  if (!session) {
    redirect('/login');
  }

  const t = getTranslator(locale, 'notifications');
  const items = await getNotificationsList(session.supabase, session.user.id, 60, locale);

  return (
    <TranslationsProvider namespaces={['notifications']}>
      <div className="space-y-6">
        <header className="space-y-1">
          <h1 className="display-condensed text-headline text-papel">{t('heading')}</h1>
        </header>

        <NotificationsList initialItems={items} />
      </div>
    </TranslationsProvider>
  );
}
