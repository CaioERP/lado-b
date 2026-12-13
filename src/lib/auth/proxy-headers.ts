import { createHmac, timingSafeEqual } from 'node:crypto';

export const PROXY_PATHNAME_HEADER = 'x-ladob-pathname';
export const PROXY_CURRENT_PATH_HEADER = 'x-ladob-current-path';
export const PROXY_PATHNAME_SIG_HEADER = 'x-ladob-pathname-sig';

function getSigningSecret(): string | null {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return secret ? secret : null;
}

export function signProxyPathname(pathname: string): string {
  const secret = getSigningSecret();
  if (!secret) {
    return '';
  }
  return createHmac('sha256', secret).update(`proxy-path:${pathname}`).digest('base64url');
}

export function verifyProxyPathname(pathname: string, signature: string | null): boolean {
  if (!pathname) {
    return false;
  }

  const secret = getSigningSecret();
  if (!secret) {
    // Allow local/test environments without a service key; every private page still checks auth.
    return true;
  }

  if (!signature) {
    return false;
  }

  const expected = signProxyPathname(pathname);
  const actualBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(actualBuf, expectedBuf);
}
