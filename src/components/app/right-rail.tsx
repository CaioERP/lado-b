'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { resolveRightRail } from '@/lib/ui/app-nav';

interface RightRailProps {
  home: ReactNode;
  trending: ReactNode;
  homeLabel: string;
  /** Label for the default rail, which renders who to follow ("Quem seguir"). */
  whoToFollowLabel: string;
  /** Label for `/em-alta`, which renders active reviewers not yet followed ("Quem mais avaliou"). */
  peopleLabel: string;
  /** Label for `/notificacoes`, which renders its own rail (Para fazer + Avisos no celular). */
  notificationsLabel: string;
  /** Label for `/u/<username>`, which renders its own rail (index, numbers, match, genres). */
  profileLabel: string;
  /** Generic label for album, group and round pages, which render their own rail content. */
  contextLabel: string;
}

/**
 * Desktop right rail (xl+): open rounds + who to follow on Início, active reviewers on /em-alta,
 * the page's own rail on album, artist, profile, group, round and notifications pages (through
 * `trending`, which hosts those slots), and who to follow elsewhere. When a slot renders nothing
 * (e.g. /em-alta with no unfollowed reviewers or default rail with nobody to follow), `:has(*)`
 * keeps `<aside>` hidden and unfocusable.
 */
export function RightRail({
  home,
  trending,
  homeLabel,
  whoToFollowLabel,
  peopleLabel,
  notificationsLabel,
  profileLabel,
  contextLabel,
}: RightRailProps) {
  const kind = resolveRightRail(usePathname() ?? '/');

  const label =
    kind === 'home'
      ? homeLabel
      : kind === 'trending-people'
        ? peopleLabel
        : kind === 'notifications'
          ? notificationsLabel
          : kind === 'profile'
            ? profileLabel
            : kind === 'context'
              ? contextLabel
              : whoToFollowLabel;

  return (
    // The rail scrolls on its own and may hold no links (e.g. a closed round's track list), so it
    // must be focusable for keyboard scrolling (WCAG scrollable-region-focusable).
    <aside
      aria-label={label}
      tabIndex={0}
      className="hidden rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-agulha xl:sticky xl:top-0 xl:[&:has(*)]:block xl:h-dvh xl:overflow-y-auto xl:py-10"
    >
      {kind === 'home' ? home : trending}
    </aside>
  );
}
