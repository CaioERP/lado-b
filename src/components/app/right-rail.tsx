'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { resolveRightRail } from '@/lib/ui/app-nav';

interface RightRailProps {
  home: ReactNode;
  trending: ReactNode;
  homeLabel: string;
  trendingLabel: string;
}

/**
 * Desktop right rail (xl+): open rounds + who to follow on Início, weekly trending + who to follow
 * on other pages, hidden on /em-alta itself.
 */
export function RightRail({ home, trending, homeLabel, trendingLabel }: RightRailProps) {
  const kind = resolveRightRail(usePathname() ?? '/');

  if (kind === 'none') {
    return null;
  }

  return (
    <aside
      aria-label={kind === 'home' ? homeLabel : trendingLabel}
      className="hidden xl:sticky xl:top-0 xl:block xl:h-dvh xl:overflow-y-auto xl:py-10"
    >
      {kind === 'home' ? home : trending}
    </aside>
  );
}
