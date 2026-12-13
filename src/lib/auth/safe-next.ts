const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
const DISALLOWED_REDIRECT_PREFIXES = ['/login', '/bem-vindo', '/auth/callback', '/auth/signout'];

/**
 * Ensures post-auth redirect targets are strictly same-origin relative paths.
 * Rejects absolute URLs, protocol-relative URLs, backslashes, and control chars.
 */
export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw) {
    return '/';
  }

  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('\\') ||
    CONTROL_CHARS_RE.test(trimmed)
  ) {
    return '/';
  }

  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') {
      return '/';
    }

    if (
      DISALLOWED_REDIRECT_PREFIXES.some(
        (prefix) => parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`),
      )
    ) {
      return '/';
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
}
