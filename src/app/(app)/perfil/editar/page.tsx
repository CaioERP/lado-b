import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  getCurrentSession,
  getProfileManualTopAlbumsCount,
  resolveFallbackDisplayName,
} from '@/lib/data/profiles';
import { getUserPushSettings } from '@/lib/data/push';
import { hasEmailPasswordIdentity } from '@/lib/domain/auth';
import { resolveTopAlbumsMode } from '@/lib/domain/top-albums';
import { getTranslations } from '@/lib/i18n/server';
import { AccountDataSection } from './account-data-section';
import { EditProfileForm } from './edit-profile-form';
import { PasswordSettingsSection } from './password-settings-section';
import { ProfileSettingsSection } from './profile-settings-section';
import { PushSettingsSection } from './push-settings-section';
import { TranslationsProvider } from '@/lib/i18n/provider';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('profileEdit');
  return {
    title: t('metadataTitle'),
  };
}

export default async function EditProfilePage() {
  const [session, t] = await Promise.all([getCurrentSession(), getTranslations('profileEdit')]);
  if (!session) {
    redirect('/login?next=/perfil/editar');
  }

  const username = session.profile?.username?.trim() || null;
  if (!username) {
    redirect('/bem-vindo?next=/perfil/editar');
  }

  const [displayName, manualTopAlbumsCount, authUserResult, pushSettings] = await Promise.all([
    Promise.resolve(resolveFallbackDisplayName(session.user, session.profile)),
    getProfileManualTopAlbumsCount(session.supabase, session.user.id),
    session.supabase.auth.getUser(),
    getUserPushSettings(session.supabase, session.user.id),
  ]);

  const authUser = authUserResult.data.user;
  const hasPassword = hasEmailPasswordIdentity(authUser);
  const accountEmail = authUser?.email ?? session.user.email ?? null;
  const topAlbumsMode = resolveTopAlbumsMode(session.profile?.top_albums_mode);
  const isPublic = session.profile?.is_public ?? true;
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;

  return (
    <TranslationsProvider namespaces={['profileEdit', 'onboarding', 'auth', 'push']}>
      <div className="space-y-6">
        <header className="space-y-2">
          <Link
            href={`/u/${username}`}
            className="inline-flex min-h-11 items-center gap-1.5 text-caption text-encarte transition-colors hover:text-papel"
          >
            <span aria-hidden="true">←</span>
            <span>{t('backToProfile', { username })}</span>
          </Link>

          <div>
            <h1 className="display-condensed text-headline text-papel">{t('heading')}</h1>
            <p className="mt-1 text-caption text-encarte">{t('subtitle')}</p>
          </div>
        </header>

        <EditProfileForm
          userId={session.user.id}
          initialDisplayName={displayName}
          initialUsername={username}
          initialBio={session.profile?.bio ?? ''}
          initialAvatarUrl={session.profile?.avatar_url ?? null}
          initialAvatarColor={session.profile?.avatar_color ?? '#B9A6FF'}
        />

        <section
          aria-labelledby="appearance-link-heading"
          className="space-y-3 border-t border-linha pt-6"
        >
          <div className="space-y-1">
            <h2 id="appearance-link-heading" className="text-sub font-semibold text-papel">
              {t('appearanceLinkHeading')}
            </h2>
            <p className="max-w-[58ch] text-caption text-encarte">
              {t('appearanceLinkDescription')}
            </p>
          </div>

          <Link
            href="/perfil/personalizar"
            data-testid="edit-profile-appearance-link"
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80"
          >
            {t('appearanceLinkCta')}
          </Link>
        </section>

        <ProfileSettingsSection
          username={username}
          initialTopAlbumsMode={topAlbumsMode}
          initialIsPublic={isPublic}
          manualTopAlbumsCount={manualTopAlbumsCount}
        />

        <PushSettingsSection
          initialSubscribedEndpoints={pushSettings.subscribedEndpoints}
          initialSubscriptionCount={pushSettings.subscriptionCount}
          initialDisabledKinds={pushSettings.disabledKinds}
          vapidPublicKey={vapidPublicKey}
        />

        <PasswordSettingsSection email={accountEmail} initialHasPassword={hasPassword} />

        <AccountDataSection username={username} />

        <section aria-labelledby="signout-heading" className="space-y-3 border-t border-linha pt-6">
          <div className="space-y-1">
            <h2 id="signout-heading" className="text-sub font-semibold text-papel">
              {t('sessionHeading')}
            </h2>
            <p className="max-w-[58ch] text-caption text-encarte">{t('sessionDescription')}</p>
          </div>

          <form action="/auth/signout" method="post">
            <Button type="submit" variant="secondary" data-testid="edit-profile-signout">
              {t('sessionSignOut')}
            </Button>
          </form>
        </section>
      </div>
    </TranslationsProvider>
  );
}
