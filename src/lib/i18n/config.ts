export const LOCALES = ['pt-BR', 'en'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'pt-BR';

export const LOCALE_COOKIE_NAME = 'NEXT_LOCALE';
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

export function isLocale(value: unknown): value is Locale {
  return value === 'pt-BR' || value === 'en';
}

export function normalizeLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export function intlLocale(locale: Locale): 'pt-BR' | 'en-US' {
  return locale === 'en' ? 'en-US' : 'pt-BR';
}

export function ogLocale(locale: Locale): 'pt_BR' | 'en_US' {
  return locale === 'en' ? 'en_US' : 'pt_BR';
}

export function otherLocale(locale: Locale): Locale {
  return locale === 'en' ? 'pt-BR' : 'en';
}

export interface ResolveLocaleInput {
  cookie?: string | null;
  acceptLanguage?: string | null;
}

interface LanguagePreference {
  quality: number;
  index: number;
}

/**
 * Parses an HTTP `Accept-Language` header and returns `'en'` when any `en*` language range
 * is preferred over `pt*` (higher q-value, or equal q-value appearing earlier); otherwise `'pt-BR'`.
 */
function parseAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) {
    return DEFAULT_LOCALE;
  }

  let bestEn: LanguagePreference | null = null;
  let bestPt: LanguagePreference | null = null;

  const entries = header.split(',');

  for (let index = 0; index < entries.length; index += 1) {
    const rawEntry = entries[index]?.trim();
    if (!rawEntry) {
      continue;
    }

    const parts = rawEntry.split(';');
    const rawTag = parts[0]?.trim().toLowerCase() ?? '';
    if (!rawTag) {
      continue;
    }

    let quality = 1;
    let validQuality = true;

    for (let i = 1; i < parts.length; i += 1) {
      const param = parts[i]?.trim().toLowerCase() ?? '';
      if (!param.startsWith('q=')) {
        continue;
      }
      const rawQ = param.slice(2).trim();
      const parsed = Number(rawQ);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
        validQuality = false;
      } else {
        quality = parsed;
      }
      break;
    }

    if (!validQuality || quality === 0) {
      continue;
    }

    const isEn = rawTag === 'en' || rawTag.startsWith('en-');
    const isPt = rawTag === 'pt' || rawTag.startsWith('pt-');

    if (isEn) {
      if (!bestEn || quality > bestEn.quality) {
        bestEn = { quality, index };
      }
    } else if (isPt) {
      if (!bestPt || quality > bestPt.quality) {
        bestPt = { quality, index };
      }
    }
  }

  if (!bestEn) {
    return DEFAULT_LOCALE;
  }

  if (!bestPt) {
    return 'en';
  }

  if (bestEn.quality > bestPt.quality) {
    return 'en';
  }

  if (bestEn.quality === bestPt.quality && bestEn.index < bestPt.index) {
    return 'en';
  }

  return DEFAULT_LOCALE;
}

/**
 * Resolves the active locale in priority order:
 * 1. Valid `NEXT_LOCALE` cookie (`'pt-BR'` | `'en'`)
 * 2. `Accept-Language` header (`en*` preferred over `pt*` -> `'en'`, else `'pt-BR'`)
 */
export function resolveLocale({ cookie, acceptLanguage }: ResolveLocaleInput): Locale {
  if (isLocale(cookie)) {
    return cookie;
  }

  return parseAcceptLanguage(acceptLanguage);
}
