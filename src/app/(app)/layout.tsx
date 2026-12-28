import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { AlbumRightRailHost } from '@/components/app/album-right-rail-host';
import { AppFooter } from '@/components/app/app-footer';
import { AppNav } from '@/components/app/app-nav';
import { AppNavWithRounds } from '@/components/app/app-nav-with-rounds';
import { LanguageSwitchLink } from '@/components/app/language-switch-link';
import { RightRail } from '@/components/app/right-rail';
import { RouteRail } from '@/components/app/route-rail';
import { ServiceWorkerRegistrar } from '@/components/app/service-worker-registrar';
import { SkipLink } from '@/components/app/skip-link';
import { VisitorShell } from '@/components/app/visitor-shell';
import { HomeRail } from '@/components/home/home-rail';
import { TrendingRail, TrendingRailSkeleton } from '@/components/trending/trending-rail';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Wordmark } from '@/components/ui/wordmark';
import { isAdminUser } from '@/lib/admin/access';
import {
  PROXY_CURRENT_PATH_HEADER,
  PROXY_PATHNAME_HEADER,
  PROXY_PATHNAME_SIG_HEADER,
  verifyProxyPathname,
} from '@/lib/auth/proxy-headers';
import { isPublicProfilePath } from '@/lib/auth/public-routes';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import { getCurrentSession, resolveFallbackDisplayName } from '@/lib/data/profiles';
import { getUnreadNotificationCount } from '@/lib/data/social';
import { getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { isPhoneRequest } from '@/lib/ui/device-server';

export const dynamic = 'force-dynamic';

function BellIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <path
        d="M5.25 8.5C5.25 5.87665 7.37665 3.75 10 3.75C12.6234 3.75 14.75 5.87665 14.75 8.5V12.25L16.25 14.25H3.75L5.25 12.25V8.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M8.25 14.75C8.5 15.65 9.15 16.25 10 16.25C10.85 16.25 11.5 15.65 11.75 14.75"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default async function AppShellLayout({
  children,
  rail,
}: {
  children: ReactNode;
  rail: ReactNode;
}) {
  // Identity is verified locally (no round-trip), so the profile and the unread count can be
  // fetched concurrently instead of one after the other.
  const identity = await getSessionIdentity();
  if (!identity) {
    const headerStore = await headers();
    const pathname = headerStore.get(PROXY_PATHNAME_HEADER) ?? '';
    const signature = headerStore.get(PROXY_PATHNAME_SIG_HEADER);

    if (!isPublicProfilePath(pathname) || !verifyProxyPathname(pathname, signature)) {
      redirect('/login');
    }

    const currentPath = sanitizeNextPath(headerStore.get(PROXY_CURRENT_PATH_HEADER) ?? pathname);
    return <VisitorShell initialPath={currentPath}>{children}</VisitorShell>;
  }

  const [session, unreadNotifications, isPhone, t, tTrending] = await Promise.all([
    getCurrentSession(),
    getUnreadNotificationCount(identity.supabase, identity.user.id),
    isPhoneRequest(),
    getTranslations('shell'),
    getTranslations('trending'),
  ]);
  if (!session) {
    redirect('/login');
  }

  const username = session.profile?.username?.trim() || null;
  if (!username) {
    redirect('/bem-vindo');
  }

  const unreadBadgeLabel = unreadNotifications > 99 ? '99+' : String(unreadNotifications);
  const unreadSuffix = t('unreadSuffix', { count: unreadNotifications });

  const displayName = resolveFallbackDisplayName(session.user, session.profile);
  const avatarUrl = session.profile?.avatar_url?.trim() || null;
  const avatarColor = session.profile?.avatar_color?.trim() || null;
  const isAdmin = isAdminUser(session.user.id);

  return (
    <div className="min-h-dvh bg-vinil text-papel lg:mx-auto lg:grid lg:max-w-[1080px] lg:grid-cols-[240px_minmax(0,680px)] lg:gap-10 lg:px-6 xl:max-w-[1348px] xl:grid-cols-[240px_minmax(0,680px)_300px]">
      <ServiceWorkerRegistrar />
      <SkipLink />

      {/* Mobile top header */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-linha bg-vinil/95 px-5 py-3 backdrop-blur-sm lg:hidden">
        <Link href="/" className="inline-flex min-h-11 items-center" aria-label={t('homeAria')}>
          <Wordmark size="sm" />
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/notificacoes"
            data-testid="notifications-bell-mobile"
            data-unread-count={unreadNotifications}
            className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-control text-papel transition-colors hover:bg-capa"
          >
            <BellIcon />
            <span className="sr-only">{t('navNotifications')}</span>
            {unreadNotifications > 0 ? (
              <span className="absolute right-1 top-1 inline-flex min-w-5 items-center justify-center rounded-pill bg-agulha px-1 text-[0.6875rem] font-semibold leading-4 tabular-nums text-vinil">
                <span className="sr-only"> (</span>
                {unreadBadgeLabel}
                <span className="sr-only"> {unreadSuffix})</span>
              </span>
            ) : null}
          </Link>
        </div>
      </header>

      {/* Desktop sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-between lg:border-r lg:border-linha lg:py-8 lg:pr-6">
        <div className="space-y-8">
          <Link href="/" className="inline-flex min-h-11 items-center" aria-label={t('homeAria')}>
            <Wordmark size="sm" />
          </Link>
          <Suspense
            fallback={
              <AppNav
                username={username}
                variant="sidebar"
                unreadNotifications={unreadNotifications}
              />
            }
          >
            <AppNavWithRounds
              supabase={identity.supabase}
              viewerId={identity.user.id}
              username={username}
              variant="sidebar"
              unreadNotifications={unreadNotifications}
            />
          </Suspense>
        </div>

        <div className="space-y-2 border-t border-linha pt-4">
          <Link
            href={`/u/${username}`}
            className="flex min-h-11 items-center gap-2.5 rounded-control px-1.5 py-1 transition-colors hover:bg-capa"
          >
            <Avatar name={displayName} src={avatarUrl} color={avatarColor} size="sm" decorative />
            <div className="min-w-0 flex-1">
              <p className="truncate text-caption font-semibold text-papel">{displayName}</p>
              <p className="truncate text-caption text-encarte">@{username}</p>
            </div>
          </Link>

          <div className="flex flex-col">
            {isAdmin ? (
              <Link
                href="/admin"
                className="inline-flex min-h-11 items-center px-1.5 text-caption font-semibold text-encarte transition-colors hover:text-papel"
              >
                {t('admin')}
              </Link>
            ) : null}
            <Link
              href="/privacidade"
              className="inline-flex min-h-11 items-center px-1.5 text-caption text-encarte transition-colors hover:text-papel"
            >
              {t('privacyAndTerms')}
            </Link>
            <LanguageSwitchLink className="inline-flex min-h-11 items-center px-1.5 text-left text-caption text-encarte transition-colors hover:text-papel" />
            <form action="/auth/signout" method="post">
              <Button
                type="submit"
                variant="ghost"
                className="w-full justify-start px-1.5! text-caption! font-normal! text-encarte! hover:text-papel!"
              >
                {t('signOut')}
              </Button>
            </form>
          </div>
        </div>
      </aside>

      {/* Main content column (max 680px) */}
      <main
        id="conteudo-principal"
        tabIndex={-1}
        className="mx-auto w-full max-w-[680px] px-5 pb-24 pt-6 focus:outline-none lg:mx-0 lg:px-0 lg:py-10"
      >
        {children}
        <AppFooter isAdmin={isAdmin} />
      </main>

      {/* Desktop right rail (xl+): open rounds on Início, route-specific rail on /album/[id], /grupos/[id] and /notificacoes, weekly trending elsewhere */}
      <RightRail
        homeLabel={t('homeRailAria')}
        trendingLabel={tTrending('railAria')}
        peopleLabel={tTrending('peopleRailAria')}
        notificationsLabel={t('notificationsRailAria')}
        profileLabel={t('profileRailAria')}
        contextLabel={t('sideRailAria')}
        home={
          isPhone ? null : (
            <Suspense fallback={<TrendingRailSkeleton />}>
              <HomeRail supabase={identity.supabase} viewerId={identity.user.id} />
            </Suspense>
          )
        }
        trending={
          isPhone ? null : (
            <AlbumRightRailHost>
              <RouteRail slot={rail}>
                <Suspense fallback={<TrendingRailSkeleton />}>
                  <TrendingRail supabase={identity.supabase} viewerId={identity.user.id} />
                </Suspense>
              </RouteRail>
            </AlbumRightRailHost>
          )
        }
      />

      {/* Mobile bottom navigation */}
      <Suspense fallback={<AppNav username={username} variant="bottom" />}>
        <AppNavWithRounds
          supabase={identity.supabase}
          viewerId={identity.user.id}
          username={username}
          variant="bottom"
        />
      </Suspense>
    </div>
  );
}
