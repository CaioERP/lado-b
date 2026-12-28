'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { resolveRightRailRoute, type RightRailKind } from '@/lib/ui/right-rail-routes';

export const ALBUM_RIGHT_RAIL_SLOT_ID = 'album-right-rail-slot';

interface RightRailProps {
  labels: Record<RightRailKind, string>;
  home: ReactNode;
  /** Route-specific `@rail` parallel slot content. */
  slot: ReactNode;
  /** Default global desktop right rail ("Quem seguir"). */
  people: ReactNode;
}

/**
 * Desktop right rail (xl+): resolves both the accessible label and the slot content from the
 * route table (`resolveRightRailRoute`). The `@rail` slot is rendered only when the table selects
 * `slot` so soft navigation away from a `@rail` route falls back to `people` even though Next.js
 * retains the previous `@rail` segment. When the active content renders nothing, `:has(*)` keeps
 * `<aside>` hidden and unfocusable.
 */
export function RightRail({ labels, home, slot, people }: RightRailProps) {
  const route = resolveRightRailRoute(usePathname());

  let body: ReactNode;
  switch (route.content) {
    case 'home':
      body = home;
      break;
    case 'album':
      body = <div id={ALBUM_RIGHT_RAIL_SLOT_ID} data-testid="album-tracks-rail" />;
      break;
    case 'slot':
      body = slot;
      break;
    case 'people':
      body = people;
      break;
  }

  return (
    // The rail scrolls on its own and may hold no links (e.g. a closed round's track list), so it
    // must be focusable for keyboard scrolling (WCAG scrollable-region-focusable).
    <aside
      aria-label={labels[route.kind]}
      tabIndex={0}
      className="hidden rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-agulha xl:sticky xl:top-0 xl:[&:has(*)]:block xl:h-dvh xl:overflow-y-auto xl:py-10"
    >
      {body}
    </aside>
  );
}
