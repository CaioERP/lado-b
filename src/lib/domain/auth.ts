import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import type { ValidationResult } from './profile';

export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;

export type AuthMode = 'signin' | 'signup';

/**
 * Parses the `/login?modo=...` query parameter into an `AuthMode`.
 * Only `'criar'` opens the sign-up tab; any other value defaults to `'signin'`.
 */
export function parseLoginMode(raw: string | null | undefined): AuthMode {
  if (typeof raw !== 'string') {
    return 'signin';
  }
  return raw.trim().toLowerCase() === 'criar' ? 'signup' : 'signin';
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function getAuthErrorMessages(locale: Locale = DEFAULT_LOCALE) {
  const t = getTranslator(locale, 'auth');
  const tCommon = getTranslator(locale, 'common');
  return {
    invalidCredentials: t('errInvalidCredentials'),
    existingAccount: t('errExistingAccount'),
    rateLimited: t('errRateLimited'),
    weakPassword: t('errWeakPassword', { min: PASSWORD_MIN_LENGTH }),
    samePassword: t('errSamePassword'),
    wrongCurrentPassword: t('errWrongCurrentPassword'),
    invalidEmail: t('errInvalidEmail'),
    signupDisabled: t('errSignupDisabled'),
    genericSignIn: t('errGenericSignIn'),
    genericSignUp: t('errGenericSignUp'),
    genericVerifyPassword: t('errGenericVerifyPassword'),
    genericUpdatePassword: t('errGenericUpdatePassword'),
    serviceUnavailable: tCommon('serviceUnavailable'),
  } as const;
}

export const AUTH_ERROR_MESSAGES = getAuthErrorMessages(DEFAULT_LOCALE);

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateEmail(
  raw: string,
  locale: Locale = DEFAULT_LOCALE,
): ValidationResult<string> {
  const t = getTranslator(locale, 'auth');
  const normalized = normalizeEmail(raw);

  if (!normalized) {
    return { ok: false, error: t('errEmailRequired') };
  }

  if (normalized.length > EMAIL_MAX_LENGTH || !EMAIL_REGEX.test(normalized)) {
    return { ok: false, error: t('errInvalidEmail') };
  }

  return { ok: true, value: normalized };
}

/**
 * Validates a password entered on sign-in (only checks non-empty to avoid leaking policy details).
 * Passwords are never trimmed so intentional leading/trailing spaces remain intact.
 */
export function validateSignInPassword(
  raw: string,
  locale: Locale = DEFAULT_LOCALE,
): ValidationResult<string> {
  const t = getTranslator(locale, 'auth');
  if (raw.length === 0) {
    return { ok: false, error: t('errSignInPasswordRequired') };
  }

  if (raw.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, error: t('errInvalidCredentials') };
  }

  return { ok: true, value: raw };
}

/**
 * Validates a newly chosen password (sign-up or password creation/update).
 * Matches Supabase Auth `password_min_length = 8` and bcrypt's 72-character ceiling.
 */
export function validateNewPassword(
  raw: string,
  locale: Locale = DEFAULT_LOCALE,
): ValidationResult<string> {
  const t = getTranslator(locale, 'auth');
  if (raw.length === 0) {
    return { ok: false, error: t('errNewPasswordRequired') };
  }

  if (raw.length < PASSWORD_MIN_LENGTH) {
    return {
      ok: false,
      error: t('errNewPasswordTooShort', { min: PASSWORD_MIN_LENGTH }),
    };
  }

  if (raw.length > PASSWORD_MAX_LENGTH) {
    return {
      ok: false,
      error: t('errNewPasswordTooLong', { max: PASSWORD_MAX_LENGTH }),
    };
  }

  if (raw.trim().length === 0) {
    return {
      ok: false,
      error: t('errNewPasswordWhitespaceOnly'),
    };
  }

  return { ok: true, value: raw };
}

export function validateCurrentPassword(
  raw: string,
  locale: Locale = DEFAULT_LOCALE,
): ValidationResult<string> {
  const t = getTranslator(locale, 'auth');
  if (raw.length === 0) {
    return { ok: false, error: t('errCurrentPasswordRequired') };
  }

  if (raw.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, error: t('errWrongCurrentPassword') };
  }

  return { ok: true, value: raw };
}

export function validatePasswordConfirmation(
  password: string,
  confirmation: string,
  locale: Locale = DEFAULT_LOCALE,
): ValidationResult<string> {
  const t = getTranslator(locale, 'auth');
  if (confirmation.length === 0) {
    return { ok: false, error: t('errConfirmPasswordRequired') };
  }

  if (confirmation !== password) {
    return { ok: false, error: t('errPasswordsMismatch') };
  }

  return { ok: true, value: confirmation };
}

export interface SupabaseAuthErrorLike {
  code?: string;
  status?: number;
  message?: string;
}

export type SupabaseAuthErrorContext =
  'signin' | 'signup' | 'verify_current_password' | 'update_password';

export function isRateLimitAuthError(error: SupabaseAuthErrorLike | null | undefined): boolean {
  if (!error) {
    return false;
  }

  const code = error.code?.toLowerCase() ?? '';
  const message = error.message ?? '';

  return (
    error.status === 429 ||
    code === 'over_request_rate_limit' ||
    code === 'over_email_send_rate_limit' ||
    /rate limit|too many requests/i.test(message)
  );
}

/**
 * Maps Supabase Auth errors to friendly, consistent localized copy without ever echoing raw errors.
 */
export function mapSupabaseAuthError(
  error: SupabaseAuthErrorLike | null | undefined,
  context: SupabaseAuthErrorContext,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const messages = getAuthErrorMessages(locale);

  if (isRateLimitAuthError(error)) {
    return messages.rateLimited;
  }

  const code = error?.code?.toLowerCase() ?? '';
  const message = error?.message ?? '';
  const status = error?.status;

  if (context === 'signin') {
    if (
      code === 'invalid_credentials' ||
      code === 'email_not_confirmed' ||
      status === 400 ||
      /invalid login credentials|invalid credentials/i.test(message)
    ) {
      return messages.invalidCredentials;
    }

    return messages.genericSignIn;
  }

  if (context === 'signup') {
    if (
      code === 'user_already_exists' ||
      code === 'email_exists' ||
      /already registered|already exists|user already/i.test(message)
    ) {
      return messages.existingAccount;
    }

    if (
      code === 'weak_password' ||
      /weak password|password should be at least|password is known to be weak/i.test(message)
    ) {
      return messages.weakPassword;
    }

    if (
      code === 'email_address_invalid' ||
      (code === 'validation_failed' && /email/i.test(message)) ||
      /invalid.*email|unable to validate email/i.test(message)
    ) {
      return messages.invalidEmail;
    }

    if (code === 'signup_disabled' || code === 'email_provider_disabled') {
      return messages.signupDisabled;
    }

    return messages.genericSignUp;
  }

  if (context === 'verify_current_password') {
    if (
      code === 'invalid_credentials' ||
      status === 400 ||
      /invalid login credentials|invalid credentials/i.test(message)
    ) {
      return messages.wrongCurrentPassword;
    }

    return messages.genericVerifyPassword;
  }

  // context === 'update_password'
  if (code === 'same_password' || /different from the old password|same password/i.test(message)) {
    return messages.samePassword;
  }

  if (
    code === 'weak_password' ||
    /weak password|password should be at least|password is known to be weak/i.test(message)
  ) {
    return messages.weakPassword;
  }

  return messages.genericUpdatePassword;
}

export interface AuthUserIdentityLike {
  identities?: ReadonlyArray<{ provider?: string | null }> | null;
  app_metadata?: Record<string, unknown> | null;
}

/**
 * Returns true if the Supabase user already has an e-mail/password identity.
 * Google-only users have only `{ provider: 'google' }` until they set a password.
 */
export function hasEmailPasswordIdentity(user: AuthUserIdentityLike | null | undefined): boolean {
  if (!user) {
    return false;
  }

  if (Array.isArray(user.identities) && user.identities.length > 0) {
    if (user.identities.some((identity) => identity.provider === 'email')) {
      return true;
    }
  }

  const providers = user.app_metadata?.providers;
  if (Array.isArray(providers) && providers.includes('email')) {
    return true;
  }

  return user.app_metadata?.provider === 'email';
}
