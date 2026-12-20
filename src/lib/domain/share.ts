export { stripReviewMentionsToPlainText } from '@/lib/domain/mentions';

/**
 * Helpers for the "Compartilhar" share cards: every shared image carries a link back to the
 * app, so whoever receives it lands on the public landing page.
 */

/** Resolves the public app URL for share links (production domain when configured). */
export function resolveShareAppUrl(
  configuredSiteUrl: string | null | undefined,
  currentOrigin: string | null | undefined,
): string | null {
  for (const candidate of [configuredSiteUrl, currentOrigin]) {
    const trimmed = candidate?.trim();
    if (!trimmed) {
      continue;
    }
    try {
      const url = new URL(trimmed);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        continue;
      }
      return url.origin;
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

/** Appends the app link on its own line, so chat apps show it as a tappable link. */
export function buildShareTextWithLink(text: string, appUrl: string | null): string {
  const cleanText = text.trim();
  if (!appUrl) {
    return cleanText;
  }
  return cleanText ? `${cleanText}\n${appUrl}` : appUrl;
}
