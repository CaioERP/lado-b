'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { isAlbumDetailPath } from '@/lib/domain/tracklist-preview';

export const ALBUM_RIGHT_RAIL_SLOT_ID = 'album-right-rail-slot';

/**
 * Replaces the default desktop right rail with a mount slot for the album tracklist
 * when viewing `/album/[id]`. On every other route it renders children untouched.
 */
export function AlbumRightRailHost({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  if (isAlbumDetailPath(pathname)) {
    return <div id={ALBUM_RIGHT_RAIL_SLOT_ID} data-testid="album-tracks-rail" />;
  }

  return <>{children}</>;
}
