'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { buildLoginHref } from '@/lib/auth/public-routes';

interface VisitorLoginLinkProps {
  initialPath: string;
  className?: string;
  children: ReactNode;
}

/**
 * Keeps `/login?next=<current path>` accurate across client-side navigations inside the shared
 * visitor layout while rendering the server-known path immediately during SSR.
 */
export function VisitorLoginLink({ initialPath, className, children }: VisitorLoginLinkProps) {
  const pathname = usePathname();
  const targetPath = pathname && pathname.startsWith('/') ? pathname : initialPath;

  return (
    <Link href={buildLoginHref(targetPath)} className={className}>
      {children}
    </Link>
  );
}
