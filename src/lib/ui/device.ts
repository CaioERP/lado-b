/**
 * Detects handheld phone User-Agents (iPhone, iPod, or Android with Mobile) so the server
 * can skip generating the desktop-only right rail while leaving tablets and desktop mode intact.
 */
export function isPhoneUserAgent(userAgent: string | null): boolean {
  if (!userAgent) {
    return false;
  }

  if (/iPhone|iPod/i.test(userAgent)) {
    return true;
  }

  return /Android/i.test(userAgent) && /\bMobile\b/i.test(userAgent);
}
