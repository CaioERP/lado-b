import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
export const USERNAME_REGEX = /^[a-z0-9_.]{3,20}$/;

/**
 * Reserved usernames blocked both in the database constraint (`profiles_username_not_reserved_check`)
 * and in app validation. Keep in sync with `supabase/migrations/20261213120000_m1_profiles_follows_avatars.sql`.
 */
export const RESERVED_USERNAMES = [
  'admin',
  'api',
  'app',
  'auth',
  'dev',
  'login',
  'logout',
  'sair',
  'perfil',
  'u',
  'configuracoes',
  'privacidade',
  'termos',
  'buscar',
  'grupos',
  'grupo',
  'rodada',
  'rodadas',
  'ladob',
  'lado_b',
  'lado.b',
  'suporte',
  'null',
  'undefined',
  'bem_vindo',
  'notificacoes',
  'fila',
  'album',
  'albuns',
  'match',
  'retrospectiva',
] as const;

const RESERVED_USERNAME_SET: ReadonlySet<string> = new Set(RESERVED_USERNAMES);

export type UsernameValidationErrorCode =
  'empty' | 'too_short' | 'too_long' | 'invalid_chars' | 'reserved';

export type UsernameValidationResult =
  { ok: true; value: string } | { ok: false; code: UsernameValidationErrorCode; error: string };

/**
 * Normalizes user input for @username: trims whitespace, removes leading "@", and lowercases.
 */
export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function isReservedUsername(username: string): boolean {
  return RESERVED_USERNAME_SET.has(normalizeUsername(username));
}

/**
 * Validates and normalizes an @username according to format and reserved-name rules.
 */
export function validateUsername(
  raw: string,
  locale: Locale = DEFAULT_LOCALE,
): UsernameValidationResult {
  const t = getTranslator(locale, 'onboarding');
  const normalized = normalizeUsername(raw);

  if (!normalized) {
    return {
      ok: false,
      code: 'empty',
      error: t('usernameErrEmpty'),
    };
  }

  if (normalized.length < USERNAME_MIN_LENGTH) {
    return {
      ok: false,
      code: 'too_short',
      error: t('usernameErrTooShort', { min: USERNAME_MIN_LENGTH }),
    };
  }

  if (normalized.length > USERNAME_MAX_LENGTH) {
    return {
      ok: false,
      code: 'too_long',
      error: t('usernameErrTooLong', { max: USERNAME_MAX_LENGTH }),
    };
  }

  if (!USERNAME_REGEX.test(normalized)) {
    return {
      ok: false,
      code: 'invalid_chars',
      error: t('usernameErrInvalidChars'),
    };
  }

  if (RESERVED_USERNAME_SET.has(normalized)) {
    return {
      ok: false,
      code: 'reserved',
      error: t('usernameErrReserved'),
    };
  }

  return { ok: true, value: normalized };
}

/**
 * Builds a valid, non-reserved @username suggestion from a person's display name.
 * Strips accents, lowercases, keeps only [a-z0-9_.], and pads/trims to 3-20 characters.
 */
export function suggestUsernameFromDisplayName(displayName: string): string {
  const ascii = displayName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  let cleaned = ascii
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_.]/g, '')
    .replace(/_{2,}/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[_.]+|[_.]+$/g, '');

  if (!cleaned) {
    cleaned = 'ouvinte';
  }

  if (cleaned.length > USERNAME_MAX_LENGTH) {
    cleaned = cleaned.slice(0, USERNAME_MAX_LENGTH).replace(/[_.]+$/g, '');
  }

  if (cleaned.length < USERNAME_MIN_LENGTH) {
    cleaned = `${cleaned}_lb`;
  }

  if (cleaned.length < USERNAME_MIN_LENGTH) {
    cleaned = 'ouvinte';
  }

  if (RESERVED_USERNAME_SET.has(cleaned)) {
    const suffix = '_lb';
    const trimmed = cleaned.slice(0, USERNAME_MAX_LENGTH - suffix.length);
    cleaned = `${trimmed}${suffix}`;
  }

  return cleaned;
}

/**
 * True when the display name is still the default the signup trigger derives from the e-mail
 * (its local part, cut to 50 chars), or empty/the generic fallback. Onboarding swaps that default
 * for the chosen @username so the app never shows something that looks like the person's e-mail.
 * Keep in sync with `handle_new_user` and migration `20261226100000_display_name_from_username`.
 */
export function isEmailDerivedDisplayName(
  displayName: string | null | undefined,
  email: string | null | undefined,
): boolean {
  const name = displayName?.trim() ?? '';
  if (name === '' || name === 'Usuário') {
    return true;
  }

  const localPart = email?.split('@')[0]?.trim().slice(0, 50) ?? '';
  return localPart !== '' && name === localPart;
}
