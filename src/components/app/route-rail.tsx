'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { isGroupDetailRailPath } from '@/lib/domain/group-page';
import { isNotificationsRailPath } from '@/lib/domain/notifications';
import { isRoundDetailRailPath } from '@/lib/domain/round';
import {
  isArtistRailPath,
  isMatchRailPath,
  isProfileRailPath,
  isRetroRailPath,
  isSearchRailPath,
  isTrendingRailPath,
} from '@/lib/ui/app-nav';

interface RouteRailProps {
  /** Route-specific `@rail` parallel slot content. */
  slot: ReactNode;
  /** Default global desktop right rail (Trending + Who to follow). */
  children: ReactNode;
}

/**
 * Picks the route-specific right rail on `/grupos/[id]`, `/grupos/[id]/rodadas/[number]`,
 * `/grupos/[id]/retrospectiva`, `/retrospectiva`, `/notificacoes`, `/u/[username]`,
 * `/artista/[id]`, `/match/[username]`, `/buscar` and `/em-alta`,
 * and falls back to the global rail everywhere else (including during soft navigation away, when
 * Next.js retains the previous `@rail` slot segment).
 */
export function RouteRail({ slot, children }: RouteRailProps) {
  const pathname = usePathname();
  if (
    isGroupDetailRailPath(pathname) ||
    isRoundDetailRailPath(pathname) ||
    isNotificationsRailPath(pathname) ||
    isProfileRailPath(pathname) ||
    isArtistRailPath(pathname) ||
    isMatchRailPath(pathname) ||
    isSearchRailPath(pathname) ||
    isTrendingRailPath(pathname) ||
    isRetroRailPath(pathname)
  ) {
    return <>{slot}</>;
  }
  return <>{children}</>;
}
