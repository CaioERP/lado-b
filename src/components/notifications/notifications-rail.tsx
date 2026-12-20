import type { SupabaseClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { NotificationsTodoList } from '@/components/notifications/notifications-todo-list';
import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getNotificationTodoData } from '@/lib/data/notifications';
import { getUserPushSettings } from '@/lib/data/push';
import { NOTIFICATION_KINDS } from '@/lib/domain/social';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { getTranslations } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';

interface NotificationsRailProps {
  supabase: SupabaseClient<Database>;
  viewerId: string;
  locale: Locale;
}

/**
 * Desktop right rail (xl+) for `/notificacoes`:
 * - Compact "Para fazer" block (when there are pending tasks)
 * - "Avisos no celular" summary with a neutral "Ajustar" link to `/perfil/editar#notificacoes`
 */
export async function NotificationsRail({ supabase, viewerId, locale }: NotificationsRailProps) {
  const [todoData, pushSettings] = await Promise.all([
    getNotificationTodoData(supabase, viewerId, locale),
    getUserPushSettings(supabase, viewerId).catch(() => ({
      subscribedEndpoints: [],
      subscriptionCount: 0,
      disabledKinds: [],
    })),
  ]);

  const t = getTranslator(locale, 'notifications');
  const totalKinds = NOTIFICATION_KINDS.length;
  const enabledKinds = Math.max(0, totalKinds - pushSettings.disabledKinds.length);

  let pushSummary: string;
  if (pushSettings.subscriptionCount === 0) {
    pushSummary = t('railPhoneAlertsOff');
  } else if (pushSettings.disabledKinds.length === 0) {
    pushSummary = t('railPhoneAlertsAllOn', { count: pushSettings.subscriptionCount });
  } else {
    pushSummary = t('railPhoneAlertsPartial', {
      count: pushSettings.subscriptionCount,
      enabled: enabledKinds,
      total: totalKinds,
    });
  }

  return (
    <div data-testid="notifications-rail" className="space-y-4">
      <NotificationsTodoList initialItems={todoData.items} variant="rail" />

      <section
        aria-labelledby="notifications-rail-phone-heading"
        data-testid="notifications-rail-phone"
        className="space-y-3 rounded-control border border-linha bg-capa p-4"
      >
        <div className="space-y-1">
          <h2 id="notifications-rail-phone-heading" className="text-sub font-semibold text-papel">
            {t('railPhoneAlertsHeading')}
          </h2>
          <p className="text-caption leading-relaxed text-encarte">{pushSummary}</p>
        </div>
        <div>
          <Link
            href="/perfil/editar#notificacoes"
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-3.5 text-caption font-semibold leading-none text-papel transition-colors hover:bg-linha"
          >
            {t('railPhoneAlertsAdjustCta')}
          </Link>
        </div>
      </section>
    </div>
  );
}

export async function NotificationsRailSkeleton() {
  const t = await getTranslations('notifications');
  return (
    <SkeletonRegion label={t('loading')} className="space-y-4">
      <div className="space-y-3 rounded-control border border-linha bg-capa p-4">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
      <div className="space-y-3 rounded-control border border-linha bg-capa p-4">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-4 w-full" />
        <Skeleton rounded="control" className="h-11 w-24" />
      </div>
    </SkeletonRegion>
  );
}
