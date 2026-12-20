'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { resolveRightRail } from '@/lib/ui/app-nav';

interface RightRailProps {
  home: ReactNode;
  trending: ReactNode;
  homeLabel: string;
  trendingLabel: string;
  /** Generic label for album, group and round pages, which render their own rail content. */
  contextLabel: string;
}

/**
 * Desktop right rail (xl+): open rounds + who to follow on Início, the page's own rail on album,
 * group and round pages (through `trending`, which hosts those slots), weekly trending + who to
 * follow elsewhere, hidden on /em-alta itself.
 */
export function RightRail({
  home,
  trending,
  homeLabel,
  trendingLabel,
  contextLabel,
}: RightRailProps) {
  const kind = resolveRightRail(usePathname() ?? '/');

  if (kind === 'none') {
    return null;
  }

  const label = kind === 'home' ? homeLabel : kind === 'context' ? contextLabel : trendingLabel;

  return (
    // The rail scrolls on its own and may hold no links (e.g. a closed round's track list), so it
    // must be focusable for keyboard scrolling (WCAG scrollable-region-focusable).
    <aside
      aria-label={label}
      tabIndex={0}
      className="hidden rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-agulha xl:sticky xl:top-0 xl:block xl:h-dvh xl:overflow-y-auto xl:py-10"
    >
      {kind === 'home' ? home : trending}
    </aside>
  );
}
