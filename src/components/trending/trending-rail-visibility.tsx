'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/** Hides the desktop "Em alta" rail on /em-alta itself, where the full list is already shown. */
export function TrendingRailVisibility({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === '/em-alta' || pathname?.startsWith('/em-alta/')) {
    return null;
  }
  return <>{children}</>;
}
