import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { NotificationsTodoList } from '@/components/notifications/notifications-todo-list';
import {
  getNotificationsActivityPage,
  getNotificationTodoData,
  hasUnreadTaskNotifications,
} from '@/lib/data/notifications';
import { NOTIFICATIONS_PAGE_SIZE } from '@/lib/domain/notifications';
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

function GearIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="2.75" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M10 3.25V4.75M10 15.25V16.75M3.25 10H4.75M15.25 10H16.75M5.23 5.23L6.29 6.29M13.71 13.71L14.77 14.77M14.77 5.23L13.71 6.29M6.29 13.71L5.23 14.77"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default async function NotificationsPage() {
  const [session, locale] = await Promise.all([getSessionIdentity(), getLocale()]);
  if (!session) {
    redirect('/login');
  }

  const t = getTranslator(locale, 'notifications');
  const [todoData, activityPage, unreadTasks] = await Promise.all([
    getNotificationTodoData(session.supabase, session.user.id, locale),
    getNotificationsActivityPage(session.supabase, session.user.id, {
      limit: NOTIFICATIONS_PAGE_SIZE,
      locale,
    }),
    hasUnreadTaskNotifications(session.supabase, session.user.id),
  ]);

  return (
    <TranslationsProvider namespaces={['notifications']}>
      <div className="space-y-6">
        <header className="flex items-center justify-between gap-3">
          <h1 className="display-condensed text-headline text-papel">{t('heading')}</h1>
          <Link
            href="/perfil/editar#notificacoes"
            aria-label={t('preferencesAria')}
            data-testid="notifications-preferences-link"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control text-encarte transition-colors hover:bg-capa hover:text-papel"
          >
            <GearIcon />
          </Link>
        </header>

        {/* Below xl, "Para fazer" sits at the top of the main column; on xl+, it moves to the right rail. */}
        <NotificationsTodoList initialItems={todoData.items} variant="main" className="xl:hidden" />

        <NotificationsList
          initialItems={activityPage.items}
          initialHasMore={activityPage.hasMore}
          initialNextCursor={activityPage.nextCursor}
          activeTodoTagAlbumIds={todoData.activeTodoTagAlbumIds}
          hasTodoTasks={todoData.items.length > 0}
          hasUnreadTaskNotifications={unreadTasks}
        />
      </div>
    </TranslationsProvider>
  );
}
