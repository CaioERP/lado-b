import { sanitizeNextPath } from './safe-next';

const PUBLIC_PROFILE_PATH_RE = /^\/u\/[^/]+(?:\/(?:seguidores|seguindo))?$/;

/**
 * Matches public profile routes reachable without an account:
 * - /u/[username]
 * - /u/[username]/seguidores
 * - /u/[username]/seguindo
 */
export function isPublicProfilePath(pathname: string): boolean {
  return PUBLIC_PROFILE_PATH_RE.test(pathname);
}

/**
 * Builds a safe `/login?next=...` link for visitors.
 */
export function buildLoginHref(nextPath: string | null | undefined): string {
  const safeNext = sanitizeNextPath(nextPath);
  if (!safeNext || safeNext === '/login') {
    return '/login';
  }
  return `/login?next=${encodeURIComponent(safeNext)}`;
}
