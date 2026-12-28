import { Suspense } from 'react';
import {
  NotificationsRail,
  NotificationsRailSkeleton,
} from '@/components/notifications/notifications-rail';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { isPhoneRequest } from '@/lib/ui/device-server';

export const dynamic = 'force-dynamic';

export default async function NotificationsRailPage() {
  const [session, isPhone, locale] = await Promise.all([
    getSessionIdentity(),
    isPhoneRequest(),
    getLocale(),
  ]);
  if (!session || isPhone) {
    return null;
  }

  return (
    <TranslationsProvider namespaces={['notifications']}>
      <Suspense fallback={<NotificationsRailSkeleton />}>
        <NotificationsRail supabase={session.supabase} viewerId={session.user.id} locale={locale} />
      </Suspense>
    </TranslationsProvider>
  );
}
