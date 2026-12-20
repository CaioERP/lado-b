'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useTranslations } from '@/lib/i18n/client';
import { BOTTOM_NAV_KEYS, isNavItemActive, SIDEBAR_NAV_KEYS, type NavKey } from '@/lib/ui/app-nav';

interface AppNavProps {
  username: string;
  variant: 'sidebar' | 'bottom';
  unreadNotifications?: number;
  pendingRoundRatings?: number;
}

interface NavItem {
  key: NavKey;
  label: string;
  href: string;
  icon: ReactNode;
  badgeCount?: number;
  pendingDotCount?: number;
}

function HomeIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <path
        d="M3.25 8.75L10 3.25L16.75 8.75V16.25C16.75 16.5261 16.5261 16.75 16.25 16.75H12.25V12.25H7.75V16.75H3.75C3.47386 16.75 3.25 16.5261 3.25 16.25V8.75Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GroupsIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <circle cx="7.5" cy="7" r="2.75" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="13.5" cy="8" r="2.25" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M2.75 16C3.45 13.5 5.2 12.25 7.5 12.25C9.8 12.25 11.55 13.5 12.25 16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M12.5 12.5C14.3 12.6 16.1 13.7 16.75 16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M13.25 13.25L16.75 16.75"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function QueueIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <path
        d="M4 5.5H16M4 10H16M4 14.5H11"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M14.25 12.75V16.25M12.5 14.5H16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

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

function ProfileIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="6.75" r="3.25" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M4 16.5C4.8 13.7 7.1 12.25 10 12.25C12.9 12.25 15.2 13.7 16 16.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AppNav({
  username,
  variant,
  unreadNotifications = 0,
  pendingRoundRatings = 0,
}: AppNavProps) {
  const pathname = usePathname() ?? '/';
  const t = useTranslations('shell');

  const itemsByKey: Record<NavKey, NavItem> = {
    home: { key: 'home', label: t('navHome'), href: '/', icon: <HomeIcon /> },
    groups: {
      key: 'groups',
      label: t('navGroups'),
      href: '/grupos',
      icon: <GroupsIcon />,
      pendingDotCount: pendingRoundRatings,
    },
    search: { key: 'search', label: t('navSearch'), href: '/buscar', icon: <SearchIcon /> },
    queue: { key: 'queue', label: t('navQueue'), href: '/fila', icon: <QueueIcon /> },
    notifications: {
      key: 'notifications',
      label: t('navNotifications'),
      href: '/notificacoes',
      icon: <BellIcon />,
      badgeCount: unreadNotifications,
    },
    profile: {
      key: 'profile',
      label: t('navProfile'),
      href: `/u/${username}`,
      icon: <ProfileIcon />,
    },
  };
  const bottomItems = BOTTOM_NAV_KEYS.map((key) => itemsByKey[key]);
  const sidebarItems = SIDEBAR_NAV_KEYS.map((key) => itemsByKey[key]);

  if (variant === 'sidebar') {
    return (
      <nav aria-label={t('primaryNavAria')}>
        <ul className="space-y-1">
          {sidebarItems.map((item) => {
            const active = isNavItemActive(pathname, item.key, username);
            const badgeCount = item.badgeCount ?? 0;
            const pendingDotCount = item.pendingDotCount ?? 0;
            const badgeText = badgeCount > 99 ? '99+' : String(badgeCount);
            const badgeSuffix = t('unreadSuffix', { count: badgeCount });
            const pendingSuffix = t('pendingRoundsSuffix', { count: pendingDotCount });

            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  data-testid={
                    item.key === 'notifications'
                      ? 'notifications-bell-desktop'
                      : item.key === 'groups'
                        ? 'nav-groups-desktop'
                        : undefined
                  }
                  data-unread-count={item.key === 'notifications' ? badgeCount : undefined}
                  data-pending-rounds={item.key === 'groups' ? pendingDotCount : undefined}
                  className={[
                    'flex min-h-11 items-center gap-3 rounded-control px-3 text-body transition-colors',
                    active
                      ? 'bg-capa font-semibold text-agulha'
                      : 'text-encarte hover:bg-capa/70 hover:text-papel',
                  ].join(' ')}
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span className="flex-1 whitespace-nowrap">{item.label}</span>
                  {badgeCount > 0 ? (
                    <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-pill bg-agulha px-1.5 text-[0.75rem] font-semibold leading-5 tabular-nums text-vinil">
                      <span className="sr-only"> (</span>
                      {badgeText}
                      <span className="sr-only"> {badgeSuffix})</span>
                    </span>
                  ) : null}
                  {pendingDotCount > 0 ? (
                    <span
                      data-testid="nav-groups-pending-dot-desktop"
                      className="inline-flex h-2.5 w-2.5 shrink-0 rounded-pill bg-agulha"
                    >
                      <span className="sr-only">
                        {' '}
                        ({pendingDotCount} {pendingSuffix})
                      </span>
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <nav
      aria-label={t('primaryNavAria')}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-linha bg-vinil/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:hidden"
    >
      <ul className="mx-auto grid max-w-[680px] grid-cols-5">
        {bottomItems.map((item) => {
          const active = isNavItemActive(pathname, item.key, username);
          const pendingDotCount = item.pendingDotCount ?? 0;
          const pendingSuffix = t('pendingRoundsSuffix', { count: pendingDotCount });

          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                data-testid={item.key === 'groups' ? 'nav-groups-mobile' : undefined}
                data-pending-rounds={item.key === 'groups' ? pendingDotCount : undefined}
                className={[
                  'flex min-h-14 flex-col items-center justify-center gap-1 px-2 py-2 text-[0.75rem] leading-none transition-colors',
                  active ? 'font-semibold text-agulha' : 'text-encarte hover:text-papel',
                ].join(' ')}
              >
                <span className="relative inline-flex">
                  {item.icon}
                  {pendingDotCount > 0 ? (
                    <span
                      aria-hidden="true"
                      data-testid="nav-groups-pending-dot"
                      className="absolute -right-1 -top-0.5 h-2 w-2 rounded-pill bg-agulha ring-2 ring-vinil"
                    />
                  ) : null}
                </span>
                <span>{item.label}</span>
                {pendingDotCount > 0 ? (
                  <span className="sr-only">
                    {' '}
                    ({pendingDotCount} {pendingSuffix})
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
